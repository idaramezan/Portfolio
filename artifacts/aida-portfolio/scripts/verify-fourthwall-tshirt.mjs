import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const resolver = read("../src/lib/fourthwall-variants.ts");
const shop = read("../src/pages/UnifiedShop.tsx");

assert.ok(
  resolver.includes(
    "product.fourthwallProductId || product.fourthwallProductUrl",
  ),
  "direct Fourthwall product links must count as configured international options",
);
assert.ok(
  shop.includes("hasConfiguredFourthwallOptions(product)"),
  "the international catalogue must use the shared Fourthwall linkage predicate",
);
assert.ok(
  shop.includes('product.category === "tshirt" && linked?.slug') &&
    shop.includes("`/shop/fourthwall/${linked.slug}`"),
  "international T-shirts must open their linked Fourthwall product",
);
assert.ok(
  shop.includes("cardVariant?.product?.primaryImage?.url") &&
    shop.includes("presentation.amountMinor"),
  "international cards must use Fourthwall imagery and pricing",
);

console.log("International Fourthwall T-shirt verification passed.");
