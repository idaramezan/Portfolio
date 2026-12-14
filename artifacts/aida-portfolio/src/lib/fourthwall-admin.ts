import type { InternationalProduct } from "./fourthwall";
import type { PrintProductOptions } from "./turkiye-products";

export const fourthwallTypes = ["Poster", "Framed", "Canvas", "T-shirt", "Mug", "Sticker", "Other merchandise"] as const;
export type FourthwallAdminType = (typeof fourthwallTypes)[number];

export function fourthwallAdminType(product: InternationalProduct, classifications?: Record<string, FourthwallAdminType>) {
  return classifications?.[product.id];
}

export function localCategoryForType(type: FourthwallAdminType) {
  switch (type) {
    case "T-shirt": return "tshirt";
    case "Mug": return "mug";
    case "Sticker":
    case "Other merchandise": return "sticker";
    default: return "print";
  }
}

export function fourthwallAdminLabel(product: InternationalProduct, classifications?: Record<string, FourthwallAdminType>) {
  return `${product.name} — ${fourthwallAdminType(product, classifications) || "Unclassified"} · ${product.price.formatted}`;
}

export function newLocalPrintOptions(): PrintProductOptions {
  return {
    sizes: [{
      id: "18x18", label: "18 × 18 cm", widthCm: 18, heightCm: 18,
      available: true, additionalPriceUsdCents: 0, isBaseSize: true, displayOrder: 1,
    }],
    framing: {
      unframedAvailable: true, framedAvailable: false, defaultFinish: "unframed",
      frameAdditionalPriceUsdCents: 30_000,
    },
  };
}
