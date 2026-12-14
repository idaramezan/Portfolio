import { pool } from "@workspace/db";
import { sendEmailBatch } from "./email";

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
    if (!subscriber.unsubscribe_token || subscriber.unsubscribed_at) {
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
    unsubscribe.searchParams.set("token", subscriber.unsubscribe_token);
    const subject = tr ? "Satış başladı!" : "It's here! Orders are now open.";
    const label = tr ? "Ürünleri keşfet" : "Explore the release";
    try {
      await sendEmailBatch([{
        to: interest.email,
        subject,
        html: `<main style="color:#173c32"><p>AEDA ART · STUDIO LETTER</p><h1>${subject}</h1><p><a href="${shop}">${label}</a></p><p><a href="${unsubscribe}">${tr ? "Abonelikten çık" : "Unsubscribe"}</a></p></main>`,
        headers: { "List-Unsubscribe": `<${unsubscribe}>` },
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
