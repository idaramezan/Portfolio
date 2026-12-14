import { pool } from "@workspace/db";
import { getFourthwallCatalog } from "../routes/international";

export const releaseLockedMessage = "This product is not yet open for orders.";

export async function lockedProductIds() {
  const result = await pool.query<{ product_id: string }>(
    `SELECT assignment.product_id FROM product_drop_products assignment
      JOIN product_drops drop_config ON drop_config.id = assignment.drop_id
      WHERE drop_config.status = 'cancelled'
        OR (drop_config.status = 'published' AND drop_config.release_at > now())`,
  );
  return new Set(result.rows.map((entry) => entry.product_id));
}

export async function lockedFourthwallProductIds() {
  const locked = await lockedProductIds();
  const linkedIds = new Set<string>();
  if (!locked.size) return linkedIds;
  const result = await pool.query(
    "SELECT payload FROM shop_settings WHERE id = 'primary'",
  );
  const products = result.rows[0]?.payload?.printProducts;
  if (!Array.isArray(products)) throw new Error("Catalogue unavailable");
  for (const product of products) {
    if (!locked.has(product.id)) continue;
    if (product.fourthwallProductId) linkedIds.add(product.fourthwallProductId);
    for (const variant of product.fourthwallVariants || []) {
      if (variant.fourthwallProductId) linkedIds.add(variant.fourthwallProductId);
    }
  }
  return linkedIds;
}

export async function hasLockedFourthwallItems(variantIds: string[]) {
  if (!variantIds.length) return false;
  const linkedIds = await lockedFourthwallProductIds();
  if (!linkedIds.size) return false;
  const catalog = await getFourthwallCatalog();
  if (catalog.expiresAt <= Date.now()) throw new Error("Catalogue unavailable");
  const variantProducts = new Map(
    catalog.products.flatMap((product) =>
      product.variants.map((variant) => [variant.id, product.id] as const),
    ),
  );
  return variantIds.some((id) => {
    const productId = variantProducts.get(id);
    return !productId || linkedIds.has(productId);
  });
}
