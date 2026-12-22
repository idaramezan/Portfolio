import { pool } from "@workspace/db";

export type AvailabilityOverride = "automatic" | "available" | "unavailable";
export type AvailabilityEdit = { productId: string; variantId?: string; mode: AvailabilityOverride };

let schema: Promise<unknown> | undefined;
function ensureTable() {
  return schema ??= pool.query(`CREATE TABLE IF NOT EXISTS fourthwall_availability_overrides (
    product_id text NOT NULL, variant_id text NOT NULL DEFAULT '',
    mode text NOT NULL CHECK (mode IN ('available','unavailable')),
    PRIMARY KEY (product_id, variant_id)
  )`).catch((error) => { schema = undefined; throw error; });
}

export async function readAvailabilityOverrides() {
  await ensureTable();
  const { rows } = await pool.query<AvailabilityEdit>(
    'SELECT product_id AS "productId", variant_id AS "variantId", mode FROM fourthwall_availability_overrides',
  );
  return rows;
}

export function validAvailabilityEdits(input: unknown): input is AvailabilityEdit[] {
  const id = (value: unknown) => typeof value === "string" && /^[A-Za-z0-9_-]{1,160}$/.test(value);
  return Array.isArray(input) && input.length <= 500 && input.every((entry) =>
    entry && id(entry.productId) && (entry.variantId === undefined || id(entry.variantId)) &&
    ["automatic", "available", "unavailable"].includes(entry.mode));
}

export async function writeAvailabilityOverrides(
  client: Pick<typeof pool, "query">,
  edits: AvailabilityEdit[],
) {
  if (!edits.length) return;
  await ensureTable();
  for (const { productId, variantId = "", mode } of edits) {
    if (mode === "automatic") {
      await client.query("DELETE FROM fourthwall_availability_overrides WHERE product_id=$1 AND variant_id=$2", [productId, variantId]);
    } else {
      await client.query(`INSERT INTO fourthwall_availability_overrides(product_id, variant_id, mode)
        VALUES ($1,$2,$3) ON CONFLICT(product_id, variant_id) DO UPDATE SET mode=EXCLUDED.mode`,
        [productId, variantId, mode]);
    }
  }
}

export async function effectiveFourthwallInventory<T extends {
  id: string; available: boolean; soldOut: boolean;
  price: { amount: number };
  variants: { id: string; available: boolean; availabilityKnown?: boolean; price: T["price"] }[];
}>(products: T[], admin = false): Promise<T[]> {
  if (!process.env.DATABASE_URL) return products;
  const edits = await readAvailabilityOverrides();
  const modes = new Map(edits.map((edit) => [`${edit.productId}:${edit.variantId || ""}`, edit.mode]));
  const { rows } = await pool.query("SELECT payload->'printProducts' AS prints FROM shop_settings WHERE id='primary'")
    .catch((error) => { if (error.code === "42P01") return { rows: [] }; throw error; });
  const publication = new Map<string, boolean>();
  for (const listing of rows[0]?.prints || []) {
    const ids = [
      listing.fourthwallProductId,
      ...(listing.fourthwallVariants || []).map((mapping: { fourthwallProductId: string; enabled?: boolean }) =>
        mapping.enabled ? mapping.fourthwallProductId : null),
    ];
    for (const id of ids.filter(Boolean))
      publication.set(id, publication.get(id) === true || listing.status === "published");
  }
  return products.map((product) => {
    const mode = modes.get(`${product.id}:`) || "automatic";
    const variants = product.variants.map((variant) => {
      const variantMode = modes.get(`${product.id}:${variant.id}`) || "automatic";
      const blocked = mode === "unavailable" || variantMode === "unavailable" ||
        (!admin && publication.get(product.id) === false);
      return {
        ...variant,
        ...(admin ? { manualAvailability: variantMode } : {}),
        available: !blocked && variant.available,
        availabilityKnown: blocked || variant.availabilityKnown,
      };
    });
    const available = variants.filter((variant) => variant.available);
    const cheapest = available.reduce<(typeof variants)[number] | undefined>((best, variant) =>
      !best || variant.price.amount < best.price.amount ? variant : best, undefined);
    return {
      ...product, variants,
      ...(admin ? { manualAvailability: mode } : {}),
      available: available.length > 0,
      soldOut: !available.length && variants.every((variant) => variant.availabilityKnown),
      price: cheapest?.price ?? product.price,
    };
  });
}
