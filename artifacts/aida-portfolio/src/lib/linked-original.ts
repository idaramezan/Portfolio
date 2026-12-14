import type { ManagedProduct } from "@/lib/store";

export function linkedOriginal(prints: ManagedProduct[], originalId: string) {
  return prints.find((print) => print.originalArtworkId === originalId);
}

export function originalTryPrice(product: ManagedProduct, rate: string | number | null | undefined) {
  if (product.priceCurrency === "TRY") {
    const price = product.priceMinor ?? product.priceUsdCents;
    return Number.isSafeInteger(price) && price > 0 ? price : null;
  }
  return rate ? Math.round(product.priceUsdCents * Number(rate)) : null;
}
