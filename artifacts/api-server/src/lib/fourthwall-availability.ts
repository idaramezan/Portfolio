export function fourthwallAvailability(
  stock: { inStock?: boolean; type?: string; quantity?: number } | undefined,
  variantState?: string,
  productState?: string,
) {
  if (variantState === "SOLD_OUT" || productState === "SOLD_OUT" || stock?.inStock === false)
    return false;
  if (stock?.inStock === true || stock?.type === "UNLIMITED") return true;
  if (stock?.type === "LIMITED" && Number.isInteger(stock.quantity))
    return stock.quantity! > 0;
  return undefined;
}
