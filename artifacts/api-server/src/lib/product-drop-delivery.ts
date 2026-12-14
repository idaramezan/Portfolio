import { pool } from "@workspace/db";
import { escapeHtml, sendEmailBatch } from "./email";

export async function deliverProductDrops(dropId?: string) {
  let sent = 0;
  for (let position = 0; position < 50; position++) {
    const result = await pool.query(
      `WITH next AS (
        SELECT i.drop_id, i.email FROM product_drop_interests i
        JOIN product_drops d ON d.id=i.drop_id
        WHERE d.status='published' AND d.release_at <= now()
          AND ($1::uuid IS NULL OR d.id=$1)
          AND (i.delivery_status='pending' OR
            (i.delivery_status IN ('sending', 'failed') AND i.claimed_at < now()-interval '5 minutes'
              AND i.first_attempt_at > now()-interval '20 hours'))
        ORDER BY i.subscribed_at LIMIT 1 FOR UPDATE OF i SKIP LOCKED
      )
      UPDATE product_drop_interests i SET delivery_status='sending',
        claimed_at=now(), first_attempt_at=coalesce(i.first_attempt_at, now())
      FROM next WHERE i.drop_id=next.drop_id AND i.email=next.email
      RETURNING i.*`,
      [dropId || null],
    );
    const interest = result.rows[0];
    if (!interest) break;
    const eligibility = await pool.query(
      `SELECT s.unsubscribe_token, s.locale, s.unsubscribed_at,
          (d.status='published' AND d.release_at <= now()) AS due
        FROM product_drops d LEFT JOIN newsletter_subscribers s ON s.email=$1
        WHERE d.id=$2`,
      [interest.email, interest.drop_id],
    );
    const subscriber = eligibility.rows[0];
    if (!subscriber?.due) {
      await pool.query(
        "UPDATE product_drop_interests SET delivery_status='pending' WHERE drop_id=$1 AND email=$2",
        [interest.drop_id, interest.email],
      );
      continue;
    }
    const registrations = await pool.query(
      `SELECT r.product_title, product->>'slug' AS slug, r.product_id
       FROM product_drop_registrations r
       JOIN product_drop_products p ON p.drop_id=r.drop_id AND p.product_id=r.product_id
       JOIN shop_settings settings ON settings.id='primary'
       CROSS JOIN LATERAL jsonb_array_elements(settings.payload->'printProducts') AS product
       WHERE r.drop_id=$1 AND r.email=$2 AND product->>'id'=r.product_id
         AND product->>'status'='published'
       ORDER BY r.product_id`,
      [interest.drop_id, interest.email],
    );
    const requestedRelease = registrations.rows.length > 0;
    if (subscriber.unsubscribed_at || (!subscriber.unsubscribe_token && !requestedRelease)) {
      await pool.query(
        "UPDATE product_drop_interests SET delivery_status='ineligible' WHERE drop_id=$1 AND email=$2",
        [interest.drop_id, interest.email],
      );
      continue;
    }
    const tr = (subscriber.locale || interest.locale) === "tr";
    const site = new URL(process.env.PUBLIC_SITE_URL || "https://www.aedaart.com");
    const shop = new URL("/shop", site).toString();
    const unsubscribe = new URL("/api/newsletter/unsubscribe", site);
    if (subscriber.unsubscribe_token) unsubscribe.searchParams.set("token", subscriber.unsubscribe_token);
    const productLinks = registrations.rows.map((entry) =>
      `<li><a href="${escapeHtml(new URL("/shop/prints/" + encodeURIComponent(entry.slug || entry.product_id), site))}">${escapeHtml(entry.product_title)}</a></li>`,
    ).join("");
    const subject = tr ? "Satış başladı!" : "It's here! Orders are now open.";
    const label = tr ? "Ürünleri keşfet" : "Explore the release";
    try {
      await sendEmailBatch([{
        to: interest.email,
        subject,
        html: `<main style="color:#173c32"><p>AEDA ART · STUDIO LETTER</p><h1>${subject}</h1><p><a href="${shop}">${label}</a></p>${productLinks ? `<ul>${productLinks}</ul>` : ""}${subscriber.unsubscribe_token ? `<p><a href="${escapeHtml(unsubscribe)}">${tr ? "Abonelikten çık" : "Unsubscribe"}</a></p>` : ""}</main>`,
        headers: subscriber.unsubscribe_token ? { "List-Unsubscribe": `<${unsubscribe}>` } : undefined,
      }], `product-drop/${interest.drop_id}/${interest.delivery_key}`);
      await pool.query(
        "UPDATE product_drop_interests SET delivery_status='sent', delivered_at=now() WHERE drop_id=$1 AND email=$2",
        [interest.drop_id, interest.email],
      );
      sent++;
    } catch {
      await pool.query(
        "UPDATE product_drop_interests SET delivery_status='failed' WHERE drop_id=$1 AND email=$2 AND delivery_status='sending'",
        [interest.drop_id, interest.email],
      );
    }
  }
  return sent;
}
