import { pool } from "@workspace/db";
import { emailShell, escapeHtml, OWNER_EMAIL, sendEmailBatch } from "./email";

export async function deliverProductInterestAdminEmail(key?: string) {
  if (!process.env.RESEND_API_KEY) return;
  const result = await pool.query(
    `WITH next AS (
      SELECT admin_delivery_key FROM product_drop_registrations
      WHERE ($1::uuid IS NULL OR admin_delivery_key=$1)
        AND (admin_status='pending' OR (admin_status IN ('failed','sending')
          AND admin_claimed_at < now()-interval '5 minutes'
          AND admin_first_attempt_at > now()-interval '20 hours'))
      ORDER BY subscribed_at LIMIT 1 FOR UPDATE SKIP LOCKED
    )
    UPDATE product_drop_registrations r SET admin_status='sending',
      admin_claimed_at=now(), admin_first_attempt_at=coalesce(admin_first_attempt_at,now())
    FROM next WHERE r.admin_delivery_key=next.admin_delivery_key RETURNING r.*`,
    [key || null],
  );
  const entry = result.rows[0];
  if (!entry) return;
  try {
    const demand = await pool.query(
      "SELECT count(*) FROM product_drop_registrations WHERE drop_id=$1 AND product_id=$2",
      [entry.drop_id, entry.product_id],
    );
    const link = new URL("/admin/product-drops", process.env.PUBLIC_SITE_URL || "https://www.aedaart.com");
    link.searchParams.set("drop", entry.drop_id);
    const fields = [
      ["Collector", entry.email], ["Product", entry.product_title], ["Format", entry.format],
      ["Product Drop", entry.drop_name], ["Shipping country", entry.country],
      ["Signed up", new Date(entry.subscribed_at).toISOString()],
      ["Newsletter", entry.new_subscriber ? "New subscriber" : entry.newsletter_consent_at ? "Opted in" : "Release only / existing preferences unchanged"],
      ["Unique collectors interested", demand.rows[0]?.count],
    ];
    const image = /^https:\/\//i.test(entry.image_url || "") ? entry.image_url : null;
    await sendEmailBatch([{
      to: process.env.ORDER_NOTIFICATION_EMAIL || OWNER_EMAIL,
      subject: `New Product Drop Signup — ${String(entry.product_title).replace(/[\r\n]+/g, " ")}`,
      html: emailShell(`<h1>Someone is waiting for your art!</h1><p>A new visitor registered for this release.</p>
        ${image ? `<img width="100" src="${escapeHtml(image)}" alt="">` : ""}
        <dl>${fields.filter((field) => field[1]).map(([label, value]) => `<dt>${escapeHtml(label)}</dt><dd>${escapeHtml(value)}</dd>`).join("")}</dl>
        <p><a href="${escapeHtml(link)}">View Product Drop</a></p>`, { headerLabel: "AEDA ART · PRODUCT DROPS" }),
    }], `product-interest/${entry.admin_delivery_key}`);
    await pool.query("UPDATE product_drop_registrations SET admin_status='sent' WHERE admin_delivery_key=$1", [entry.admin_delivery_key]);
  } catch {
    await pool.query("UPDATE product_drop_registrations SET admin_status='failed' WHERE admin_delivery_key=$1", [entry.admin_delivery_key]);
  }
}
