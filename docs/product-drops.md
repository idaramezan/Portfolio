# Product Drops deployment

Railway runs `pnpm --filter @workspace/db run push` before starting the API. The exported Drizzle schema includes the drop tables. On a PostgreSQL staging database managed outside Railway, the equivalent additive SQL can be applied from the repository root with `psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f lib/db/migrations/0021_product_drops.sql`. Apply the schema before enabling the API checkout guards. Test on staging before production.

The API process checks PostgreSQL for due notifications every minute when the existing `RESEND_API_KEY` is set. Keep an API instance running and set `PUBLIC_SITE_URL` to the public storefront origin. The database stores interests, claims, and delivery outcomes. Manual send uses the same worker and requires a published, released drop. Provider calls reuse a persistent idempotency key; uncertain claims outside the retry window appear as “needs review” rather than being resent automatically.

Draft does not restrict purchases; cancelled keeps assignments locked. Restrictions affect Aeda Art checkout endpoints, not public Fourthwall storefronts or checkout URLs already issued by Fourthwall.

Before merging, verify the migration, published and cancelled boundary conditions, an existing Fourthwall cart, Türkiye checkout, and email delivery with an opted-in staging recipient. Verify unsubscribe behavior and retry/restart behavior separately.

## Release checklist

1. Review the Railway Drizzle push output on staging before approving production. Do not force a schema push or approve unrelated destructive changes. Use either the Railway pre-deploy push or the equivalent SQL for these tables, not both.
2. Verify existing local prices, shipping and checkout, then verify upcoming, cancelled and released products with both regional purchase paths. Test a Fourthwall cart created before scheduling its product.
3. Verify delivery with the existing Resend key and a single opted-in staging recipient. Confirm a rescheduled release does not send early and restart the API while a notification is pending.
4. After approval, deploy the reviewed build with the schema in place. Monitor checkout and pending or failed notifications.

For rollback, keep the additive tables and delivery records. Reverting to an API without the drop guards also removes checkout enforcement; do not roll back while relying on those guards to keep products off sale.
