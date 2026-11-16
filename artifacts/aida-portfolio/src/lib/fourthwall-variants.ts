import type { InternationalProduct } from "@/lib/fourthwall";
import { isSafeFourthwallUrl } from "@/lib/fourthwall";
import type { ManagedProduct, ProductFourthwallVariant } from "@/lib/store";

export type ResolvedFourthwallVariant = ProductFourthwallVariant & {
  product?: InternationalProduct;
  href: string;
  available: boolean;
};

export function hasConfiguredFourthwallOptions(product: ManagedProduct) {
  if (product.fourthwallVariantGroupEnabled)
    return Boolean(
      product.fourthwallVariants?.some(
        (option) => option.enabled && option.fourthwallProductId,
      ),
    );

  // Direct links are the canonical setup for merchandise such as T-shirts.
  // They resolve to a single Fourthwall product whose own variants provide
  // color, size, availability, imagery and pricing.
  return Boolean(product.fourthwallProductId || product.fourthwallProductUrl);
}

export function getPurchasableFourthwallOptions(
  variants: ResolvedFourthwallVariant[],
) {
  return variants.filter(
    (variant) =>
      variant.enabled && variant.available && variant.product?.available,
  );
}

export function getFourthwallFormats(variants: ResolvedFourthwallVariant[]) {
  const priority = new Map([
    ["poster", 0],
    ["framed", 1],
  ]);
  return [...new Set(variants.map((variant) => variant.variantType))].sort(
    (a, b) => (priority.get(a) ?? 2) - (priority.get(b) ?? 2),
  );
}

export function getOptionsForFormat(
  variants: ResolvedFourthwallVariant[],
  format: string,
) {
  return variants.filter((variant) => variant.variantType === format);
}

export function getDefaultOptionForFormat(
  variants: ResolvedFourthwallVariant[],
  format: string,
) {
  const available = getPurchasableFourthwallOptions(
    getOptionsForFormat(variants, format),
  );
  return available.sort((a, b) => {
    const priceDifference =
      (a.product?.price.amount ?? Number.POSITIVE_INFINITY) -
      (b.product?.price.amount ?? Number.POSITIVE_INFINITY);
    return priceDifference || a.sortOrder - b.sortOrder;
  })[0];
}

export function getDefaultFourthwallFormat(
  variants: ResolvedFourthwallVariant[],
  requested?: string | null,
) {
  const formats = getFourthwallFormats(variants);
  const available = formats.filter((format) =>
    Boolean(getDefaultOptionForFormat(variants, format)),
  );
  if (requested && available.includes(requested)) return requested;
  return available.includes("poster")
    ? "poster"
    : available[0] || formats[0] || "";
}

export function getFourthwallVariants(
  product: ManagedProduct,
  catalogue: InternationalProduct[],
  shopUrl: string | null,
): ResolvedFourthwallVariant[] {
  const configured = product.fourthwallVariantGroupEnabled
    ? (product.fourthwallVariants || [])
        .filter((variant) => variant.enabled && variant.fourthwallProductId)
        .sort((a, b) => a.sortOrder - b.sortOrder)
    : product.fourthwallProductId || product.fourthwallProductUrl
      ? [
          {
            id: `legacy-${product.id}`,
            fourthwallProductId: product.fourthwallProductId || "",
            fourthwallProductUrl: product.fourthwallProductUrl,
            variantType: "poster",
            label: "Poster",
            sortOrder: 0,
            isDefault: true,
            enabled: true,
          },
        ]
      : [];

  return configured.map((variant) => {
    const linked = catalogue.find(
      (item) => item.id === variant.fourthwallProductId,
    );
    const fallback =
      variant.fourthwallProductUrl &&
      isSafeFourthwallUrl(variant.fourthwallProductUrl, shopUrl)
        ? variant.fourthwallProductUrl
        : "";
    const href = linked?.externalUrl || fallback;
    return {
      ...variant,
      product: linked,
      href,
      available: Boolean(href && (linked ? linked.available : true)),
    };
  });
}

export function getDefaultFourthwallVariant(
  variants: ResolvedFourthwallVariant[],
) {
  const available = getPurchasableFourthwallOptions(variants);
  return available.find((variant) => variant.isDefault) || available[0];
}

export function getLowestFourthwallVariant(
  variants: ResolvedFourthwallVariant[],
) {
  const priced = variants
    .filter((variant) => variant.available && variant.product?.price)
    .sort(
      (a, b) => (a.product?.price.amount || 0) - (b.product?.price.amount || 0),
    );
  return priced[0] || variants.find((variant) => variant.available);
}
