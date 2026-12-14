export type TurkeyProductCategory =
  "tshirt" | "mug" | "print" | "sticker" | "aceo";

export const ACEO_DEFAULT_PRICE_MINOR = 48_500;
export const ACEO_DIMENSION = "6.4 × 8.9 cm · 2.5 × 3.5 in";

export function isAceoProduct(product: { category?: string | null }) {
  return product.category === "aceo";
}
export type PrintFraming = "framed" | "unframed";
export type TshirtColor = string;
export interface TshirtColorOption {
  id: string;
  name: string;
  hex: string;
  available: boolean;
  isDefault?: boolean;
  imageUrl?: string;
}

export interface TshirtProductOptions {
  /** Legacy configured-color list. Kept so existing saved products migrate safely. */
  availableColors?: TshirtColor[];
  colors?: TshirtColorOption[];
}

const TSHIRT_COLOR_DEFAULTS: Record<string, { name: string; hex: string }> = {
  black: { name: "Black", hex: "#171717" },
  white: { name: "White", hex: "#ffffff" },
  cream: { name: "Cream", hex: "#f2ead8" },
  grey: { name: "Grey", hex: "#8b8b87" },
  red: { name: "Red", hex: "#a93632" },
};

export function normalizeTshirtColors(options?: TshirtProductOptions): TshirtColorOption[] {
  if (options?.colors?.length) {
    return options.colors
      .filter((color) => color?.id && color?.name)
      .map((color) => ({
        ...color,
        id: color.id.trim().toLowerCase(),
        hex: color.hex || TSHIRT_COLOR_DEFAULTS[color.id]?.hex || "#d6d1c8",
        available: color.available !== false,
      }));
  }
  return (options?.availableColors || []).map((id) => ({
    id,
    name: TSHIRT_COLOR_DEFAULTS[id]?.name || id[0].toUpperCase() + id.slice(1),
    hex: TSHIRT_COLOR_DEFAULTS[id]?.hex || "#d6d1c8",
    available: true,
  }));
}

export function getDefaultTshirtColor(options?: TshirtProductOptions) {
  const colors = normalizeTshirtColors(options);
  return (
    colors.find((color) => color.isDefault && color.available) ||
    colors.find((color) => color.available) ||
    null
  );
}

export function getProductCapabilities(category?: TurkeyProductCategory) {
  const productType = category || "print";
  return {
    productType,
    isArtPrint: productType === "print",
    isTshirt: productType === "tshirt",
    supportsFraming: productType === "print",
    supportsPrintDimensions: productType === "print",
    usesArtworkPreview: productType === "print",
    supportsColorSelection: productType === "tshirt" || productType === "mug",
  };
}

export const TURKIYE_FLAT_SHIPPING_MINOR = 5_000;
export const TURKIYE_FREE_SHIPPING_THRESHOLD_MINOR = 150_000;

export function calculateTurkiyeOrderShipping(subtotalMinor: number) {
  if (!Number.isInteger(subtotalMinor) || subtotalMinor < 0)
    throw new Error("Order subtotal must be a non-negative integer.");
  if (subtotalMinor === 0) return 0;
  return subtotalMinor >= TURKIYE_FREE_SHIPPING_THRESHOLD_MINOR
    ? 0
    : TURKIYE_FLAT_SHIPPING_MINOR;
}

export function calculateTurkiyeShippingSummary(merchandiseTotalMinor: number) {
  const shippingMinor = calculateTurkiyeOrderShipping(merchandiseTotalMinor);
  const remainingMinor = Math.max(
    0,
    TURKIYE_FREE_SHIPPING_THRESHOLD_MINOR - merchandiseTotalMinor,
  );
  return {
    merchandiseTotalMinor,
    shippingMinor,
    remainingMinor,
    progressPercent: Math.min(
      100,
      (merchandiseTotalMinor / TURKIYE_FREE_SHIPPING_THRESHOLD_MINOR) * 100,
    ),
    freeShippingUnlocked:
      merchandiseTotalMinor >= TURKIYE_FREE_SHIPPING_THRESHOLD_MINOR,
    totalMinor: merchandiseTotalMinor + shippingMinor,
  };
}

export function calculateTurkiyeProductShipping(
  productQuantity: number,
  framedQuantity = 0,
) {
  if (!Number.isInteger(productQuantity) || productQuantity < 0)
    throw new Error("Product quantity must be a non-negative integer.");
  if (
    !Number.isInteger(framedQuantity) ||
    framedQuantity < 0 ||
    framedQuantity > productQuantity
  )
    throw new Error("Framed quantity must be within the product quantity.");
  if (productQuantity === 0) return 0;
  const unframedQuantity = productQuantity - framedQuantity;
  return framedQuantity > 0
    ? 35_000 + (framedQuantity - 1) * 15_000 + unframedQuantity * 5_000
    : 20_000 + (unframedQuantity - 1) * 5_000;
}

/** @deprecated Use calculateTurkiyeProductShipping for all non-original goods. */
export function calculateTurkiyePrintShipping(printQuantity: number) {
  return calculateTurkiyeProductShipping(printQuantity);
}

export interface PrintSizeOption {
  id: string;
  label: string;
  widthCm?: number;
  heightCm?: number;
  widthIn?: number;
  heightIn?: number;
  additionalPriceUsdCents: number;
  /** @deprecated Read only during legacy migration. */
  priceDifferenceUsdCents?: number;
  available: boolean;
  isBaseSize: boolean;
  displayOrder: number;
}

export interface PrintProductOptions {
  sizes: PrintSizeOption[];
  framing: {
    unframedAvailable: boolean;
    framedAvailable: boolean;
    defaultFinish?: PrintFraming;
    frameAdditionalPriceUsdCents: number;
    /** @deprecated Read only during legacy migration. */
    framePriceDifferenceUsdCents?: number;
  };
}

export function usdToCents(value: string | number) {
  const amount = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(amount) || amount < 0) return 0;
  return Math.round((amount + Number.EPSILON) * 100);
}

export function centsToUsd(value: number) {
  return (Math.max(0, Math.trunc(value || 0)) / 100).toFixed(2);
}

export function normalizePrintSizes(sizes: PrintSizeOption[]) {
  const ordered = [...sizes].map((size, index) => {
    const { priceDifferenceUsdCents, ...canonical } = size;
    return {
      ...canonical,
      id:
        size.id ||
        `size-${
          size.label
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-|-$/g, "") || index + 1
        }`,
      displayOrder: index + 1,
      isBaseSize: false,
      additionalPriceUsdCents: Math.max(
        0,
        Math.trunc(
          size.additionalPriceUsdCents ?? priceDifferenceUsdCents ?? 0,
        ),
      ),
    };
  });
  const startingIndex = ordered.findIndex((size) => size.available);
  if (startingIndex >= 0) {
    ordered[startingIndex].isBaseSize = true;
    ordered[startingIndex].additionalPriceUsdCents = 0;
  }
  return ordered;
}

export function normalizePrintOptions(options: PrintProductOptions) {
  const { framePriceDifferenceUsdCents, ...framing } = options.framing;
  return {
    sizes: normalizePrintSizes(
      [...(options.sizes || [])].sort(
        (a, b) => (a.displayOrder || 0) - (b.displayOrder || 0),
      ),
    ),
    framing: {
      ...framing,
      defaultFinish:
        options.framing.defaultFinish === "framed" &&
        options.framing.framedAvailable
          ? "framed"
          : options.framing.unframedAvailable
            ? "unframed"
            : "framed",
      frameAdditionalPriceUsdCents: Math.max(
        0,
        Math.trunc(
          options.framing.frameAdditionalPriceUsdCents ??
            framePriceDifferenceUsdCents ??
            0,
        ),
      ),
    },
  };
}

const cleanMeasurement = (value: number) =>
  Number.isInteger(value)
    ? String(value)
    : value.toFixed(1).replace(/\.0$/, "");

export function formatPrintSize(size: PrintSizeOption) {
  const hasCm = Number.isFinite(size.widthCm) && Number.isFinite(size.heightCm);
  const explicitInches =
    Number.isFinite(size.widthIn) && Number.isFinite(size.heightIn);
  const labelledInches = size.label.match(
    /([\d.]+)\s*[×x]\s*([\d.]+)\s*(?:in|inch|inches)\b/i,
  );
  const comparisonWidthIn = explicitInches
    ? size.widthIn!
    : labelledInches
      ? Number(labelledInches[1])
      : undefined;
  const comparisonHeightIn = explicitInches
    ? size.heightIn!
    : labelledInches
      ? Number(labelledInches[2])
      : undefined;
  const mismatch = Boolean(
    hasCm &&
    Number.isFinite(comparisonWidthIn) &&
    Number.isFinite(comparisonHeightIn) &&
    (Math.abs(size.widthCm! / 2.54 - comparisonWidthIn!) > 0.11 ||
      Math.abs(size.heightCm! / 2.54 - comparisonHeightIn!) > 0.11),
  );
  const measurementOnly =
    /^\s*[\d.]+\s*[×x]\s*[\d.]+\s*(cm|in|inch|inches)?\s*$/i.test(size.label);
  const name = measurementOnly ? "" : size.label.trim();
  const cm = hasCm
    ? `${cleanMeasurement(size.widthCm!)} × ${cleanMeasurement(size.heightCm!)} cm`
    : "";
  const widthIn = hasCm ? size.widthCm! / 2.54 : size.widthIn;
  const heightIn = hasCm ? size.heightCm! / 2.54 : size.heightIn;
  const inches =
    Number.isFinite(widthIn) && Number.isFinite(heightIn)
      ? `${cleanMeasurement(widthIn!)} × ${cleanMeasurement(heightIn!)} in`
      : "";
  return {
    primary: [name, cm].filter(Boolean).join(" · ") || size.label,
    secondary: hasCm || name ? inches : "",
    mismatch,
  };
}

export function getPrintConfigurationKey(
  sizeId: string,
  framing: PrintFraming,
) {
  return `${sizeId}:${framing}`;
}

export interface CalculatePrintPriceInput {
  basePriceCents: number;
  sizePriceDifferenceCents: number;
  finishPriceDifferenceCents: number;
  quantity?: number;
}

export function calculatePrintPrice({
  basePriceCents,
  sizePriceDifferenceCents,
  finishPriceDifferenceCents,
  quantity = 1,
}: CalculatePrintPriceInput) {
  const values = [
    basePriceCents,
    sizePriceDifferenceCents,
    finishPriceDifferenceCents,
    quantity,
  ];
  if (values.some((value) => !Number.isInteger(value)))
    throw new TypeError("Print pricing values must be integer cents.");
  if (
    basePriceCents < 0 ||
    sizePriceDifferenceCents < 0 ||
    finishPriceDifferenceCents < 0
  )
    throw new RangeError("Print prices and differences cannot be negative.");
  if (quantity < 1)
    throw new RangeError("Print quantity must be at least one.");

  const unitPriceCents =
    basePriceCents + sizePriceDifferenceCents + finishPriceDifferenceCents;
  return {
    unitPriceCents,
    lineTotalCents: unitPriceCents * quantity,
  };
}

export function getFinishPriceDifference(
  options: PrintProductOptions,
  finish: PrintFraming,
) {
  return finish === "framed" ? options.framing.frameAdditionalPriceUsdCents : 0;
}

export function validatePrintOptions(options?: PrintProductOptions) {
  const errors: string[] = [];
  if (!options?.sizes.length) return ["Add at least one available print size."];
  if (!options.sizes.some((size) => size.available))
    errors.push("Add at least one available print size.");
  const bases = options.sizes.filter(
    (size) => size.available && size.isBaseSize,
  );
  if (bases.length !== 1) errors.push("Choose one starting size.");
  if (bases[0] && bases[0].additionalPriceUsdCents !== 0)
    errors.push("The starting size must have no additional price.");
  if (
    options.sizes.some(
      (size) =>
        !Number.isInteger(size.additionalPriceUsdCents) ||
        size.additionalPriceUsdCents < 0,
    )
  )
    errors.push("Price differences must be zero or greater in whole cents.");
  const labels = options.sizes.map((size) => size.label.trim().toLowerCase());
  if (new Set(labels).size !== labels.length)
    errors.push("Duplicate size labels are not allowed.");
  if (!options.framing.unframedAvailable && !options.framing.framedAvailable)
    errors.push("Choose whether this print is sold framed, unframed or both.");
  const defaultFinish =
    options.framing.defaultFinish ||
    (options.framing.unframedAvailable ? "unframed" : "framed");
  if (
    (defaultFinish === "unframed" && !options.framing.unframedAvailable) ||
    (defaultFinish === "framed" && !options.framing.framedAvailable)
  )
    errors.push("Choose one available default finish.");
  if (
    !Number.isInteger(options.framing.frameAdditionalPriceUsdCents) ||
    options.framing.frameAdditionalPriceUsdCents < 0
  )
    errors.push(
      "Finish price differences must be zero or greater in whole cents.",
    );
  return errors;
}

export function getPrintStartingPrice(
  basePriceUsdCents: number,
  options?: PrintProductOptions,
) {
  if (!options) return basePriceUsdCents;
  const sizeDifference = Math.min(
    ...options.sizes
      .filter((size) => size.available)
      .map((size) => size.additionalPriceUsdCents),
  );
  const finishDifferences = [
    ...(options.framing.unframedAvailable ? [0] : []),
    ...(options.framing.framedAvailable
      ? [options.framing.frameAdditionalPriceUsdCents]
      : []),
  ];
  const finishDifference = Math.min(...finishDifferences);
  return calculatePrintPrice({
    basePriceCents: basePriceUsdCents,
    sizePriceDifferenceCents: Number.isFinite(sizeDifference)
      ? sizeDifference
      : 0,
    finishPriceDifferenceCents: Number.isFinite(finishDifference)
      ? finishDifference
      : 0,
  }).unitPriceCents;
}

export function getTurkiyeCataloguePrice(
  product: {
    kind: "print" | "original";
    category?: TurkeyProductCategory;
    priceUsdCents: number;
    printOptions?: PrintProductOptions;
  },
  usdTryRate: string | number | null,
) {
  if (product.kind === "original") {
    if (!usdTryRate || !Number.isFinite(Number(usdTryRate)))
      return Number.POSITIVE_INFINITY;
    return Math.round(product.priceUsdCents * Number(usdTryRate));
  }
  return product.category === "print"
    ? getPrintStartingPrice(product.priceUsdCents, product.printOptions)
    : product.priceUsdCents;
}
