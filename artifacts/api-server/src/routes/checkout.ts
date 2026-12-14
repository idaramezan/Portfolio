import {
  Router,
  type NextFunction,
  type Request,
  type Response,
} from "express";
import multer from "multer";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { pool } from "@workspace/db";
import { lockedProductIds, releaseLockedMessage } from "../lib/product-drops";
import { emailShell, escapeHtml, OWNER_EMAIL, sendEmail } from "../lib/email";
import { getUsdTryRate } from "./currency";
import { calculateCheckoutShipping } from "../lib/checkout-pricing";
import {
  calculatePercentageDiscount,
  isDiscountCodeFormatValid,
  normalizeDiscountCode,
} from "../lib/discounts";
import { discountCodeAppliesToItem, discountProductRef } from "../lib/discount-eligibility";

const publicRouter = Router();
export const adminCheckoutRouter = Router();
const receiptDir = path.resolve(
  process.env.PRIVATE_RECEIPTS_DIR ||
    path.join(process.env.DATA_DIR || "data", "private-receipts"),
);
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024, files: 1 },
});
const accepted = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
]);
const attempts = new Map<string, { count: number; reset: number }>();

function requireAdmin(req: Request, res: Response, next: NextFunction) {
  const expected =
    process.env.ADMIN_PASSWORD ||
    (process.env.NODE_ENV === "development" ? "a0019280718" : undefined);
  if (!expected || req.headers["x-admin-password"] !== expected)
    return res.status(401).json({ error: "Admin authentication required" });
  return next();
}
function limited(req: Request, res: Response, next: NextFunction) {
  const key = req.ip || "unknown",
    now = Date.now(),
    value = attempts.get(key);
  const current =
    !value || value.reset < now
      ? { count: 0, reset: now + 15 * 60_000 }
      : value;
  current.count++;
  attempts.set(key, current);
  if (current.count > 20)
    return res.status(429).json({ error: "Please wait before trying again." });
  return next();
}
function signatureOkay(file: Express.Multer.File) {
  const b = file.buffer;
  return file.mimetype === "application/pdf"
    ? b.subarray(0, 4).toString() === "%PDF"
    : file.mimetype === "image/png"
      ? b[0] === 0x89 && b.subarray(1, 4).toString() === "PNG"
      : file.mimetype === "image/jpeg"
        ? b[0] === 0xff && b[1] === 0xd8
        : file.mimetype === "image/webp"
          ? b.subarray(0, 4).toString() === "RIFF" &&
            b.subarray(8, 12).toString() === "WEBP"
          : false;
}
const clean = (value: unknown, max = 500) =>
  typeof value === "string" ? value.trim().slice(0, max) : "";
const checkoutItemName = (product: any, kind: string, input: any) => {
  const configured = clean(
    product?.name || product?.title || input?.metadata?.editionTitle,
    200,
  );
  if (configured) return configured;
  if (kind === "mail-club") return "Mail Club";
  if (kind === "custom-palette") return "Custom Palette";
  if (kind === "ready-palette") return "Watercolour Palette";
  if (kind === "original") return "Original Artwork";
  if (kind === "aceo") return "ACEO Original";
  return "Art Print";
};
const emailValid = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
const phoneValid = (v: string) => /^\+[1-9]\d{7,14}$/.test(v);
const formatMoney = (minor: number, currency: string) =>
  new Intl.NumberFormat(currency === "TRY" ? "tr-TR" : "en-US", {
    style: "currency",
    currency,
  }).format(minor / 100);
function productSale(regularPriceMinor: number, sale: any, now = Date.now()) {
  const percentage = sale?.enabled && Number(sale.percentage) > 0 && Number(sale.percentage) <= 100 && (!sale.startsAt || now >= Date.parse(sale.startsAt)) && (!sale.endsAt || now < Date.parse(sale.endsAt)) ? Number(sale.percentage) : 0;
  const discountAmountMinor = Math.round(regularPriceMinor * percentage / 100);
  return { regularPriceMinor, discountPercentage: percentage, discountAmountMinor, finalPriceMinor: regularPriceMinor - discountAmountMinor, discountCodeEligible: percentage === 0 || sale?.allowDiscountCodes !== false };
}

class DiscountCodeError extends Error {
  constructor(
    public reason:
      "not_found" | "inactive" | "expired" | "limit_reached" | "not_turkiye" | "not_applicable",
    message: string,
  ) {
    super(message);
  }
}

const discountMessages = {
  not_found: "That discount code isn't available.",
  inactive: "That discount code is no longer active.",
  expired: "That discount code has expired.",
  limit_reached: "That discount code has reached its usage limit.",
  not_turkiye:
    "Discount codes are currently available for Türkiye orders only.",
  not_applicable: "This discount code doesn't apply to items in your basket.",
} as const;

const discountProductIds = (discount: any): string[] =>
  Array.isArray(discount?.product_ids)
    ? discount.product_ids.filter((value: unknown) => typeof value === "string")
    : [];

async function getValidDiscount(
  codeInput: unknown,
  market: string,
  queryable: Pick<typeof pool, "query"> = pool,
) {
  if (market !== "turkiye")
    throw new DiscountCodeError("not_turkiye", discountMessages.not_turkiye);
  const code = normalizeDiscountCode(codeInput);
  if (!code || !isDiscountCodeFormatValid(code))
    throw new DiscountCodeError("not_found", discountMessages.not_found);
  const row = (
    await queryable.query(
      "SELECT * FROM discount_codes WHERE UPPER(code)=UPPER($1) AND archived_at IS NULL",
      [code],
    )
  ).rows[0];
  if (!row)
    throw new DiscountCodeError("not_found", discountMessages.not_found);
  if (!row.is_active)
    throw new DiscountCodeError("inactive", discountMessages.inactive);
  if (row.expires_at && new Date(row.expires_at) <= new Date())
    throw new DiscountCodeError("expired", discountMessages.expired);
  if (row.max_uses !== null && row.usage_count >= row.max_uses)
    throw new DiscountCodeError(
      "limit_reached",
      discountMessages.limit_reached,
    );
  return row;
}

function applyDiscount(
  quote: Awaited<ReturnType<typeof calculate>>,
  discount: any | null,
) {
  const selectedProductIds = new Set(discountProductIds(discount));
  const productScope = discount?.scope === "products";
  const eligibleItems = quote.items.filter((item) => discountCodeAppliesToItem({ scope: discount?.scope || "order", selectedRefs: selectedProductIds, item, automaticSaleAllowsCodes: item.discountCodeEligible }));
  const discountEligibleMinor = quote.items.reduce(
    (sum, item) => sum + (eligibleItems.includes(item) ? item.lineTotalMinor : 0),
    0,
  );
  if (discount && discountEligibleMinor <= 0)
    throw new DiscountCodeError("not_applicable", discountMessages.not_applicable);
  const discountPercent = discount ? Number(discount.discount_percent) : 0;
  const calculated = discount
    ? calculatePercentageDiscount(discountEligibleMinor, discountPercent)
    : { discountAmountMinor: 0, finalTotalMinor: quote.subtotalMinor };
  const merchandiseTotalMinor =
    quote.subtotalMinor - calculated.discountAmountMinor;
  const shippingMinor = calculateCheckoutShipping({
    market:
      quote.market === "turkiye" ? "turkiye" : "international_original",
    printQuantity: quote.printQuantity,
    framedQuantity: quote.framedQuantity,
    subtotalMinor: merchandiseTotalMinor,
  });
  const totalBeforeDiscountMinor = quote.subtotalMinor + shippingMinor;
  return {
    ...quote,
    shippingMinor,
    totalBeforeDiscountMinor,
    discountCode: discount?.code || null,
    discountPercent,
    discountAmountMinor: calculated.discountAmountMinor,
    merchandiseTotalMinor,
    eligibleSubtotalMinor: discountEligibleMinor,
    eligibleItems: productScope ? eligibleItems.map((item) => ({ itemType: item.kind.replaceAll("-", "_"), itemId: item.productId, quantity: item.quantity })) : [],
    grandTotalMinor: merchandiseTotalMinor + shippingMinor,
  };
}

async function ensureSchema() {
  await pool.query(`CREATE SEQUENCE IF NOT EXISTS checkout_order_number_seq`);
  await pool.query(
    `CREATE TABLE IF NOT EXISTS bank_transfer_settings (currency TEXT PRIMARY KEY, enabled BOOLEAN NOT NULL DEFAULT FALSE, account_holder TEXT NOT NULL DEFAULT '', bank_name TEXT NOT NULL DEFAULT '', iban TEXT NOT NULL DEFAULT '', swift_bic TEXT, branch_info TEXT, bank_address TEXT, instructions TEXT, notification_email TEXT, updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW())`,
  );
  await pool.query(
    `INSERT INTO bank_transfer_settings(currency) VALUES ('TRY'),('USD') ON CONFLICT DO NOTHING`,
  );
  await pool.query(
    `CREATE TABLE IF NOT EXISTS checkout_orders (id UUID PRIMARY KEY, order_number TEXT UNIQUE NOT NULL, payment_reference TEXT UNIQUE NOT NULL, idempotency_key TEXT UNIQUE NOT NULL, market TEXT NOT NULL, currency TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending', customer_full_name TEXT NOT NULL, customer_email TEXT NOT NULL, customer_phone TEXT NOT NULL, country_code TEXT NOT NULL, country_name TEXT NOT NULL, province_or_region TEXT, district TEXT, city TEXT, postal_code TEXT NOT NULL, address_line TEXT NOT NULL, delivery_notes TEXT, subtotal_minor INTEGER NOT NULL, shipping_minor INTEGER NOT NULL, grand_total_minor INTEGER NOT NULL, print_quantity INTEGER NOT NULL DEFAULT 0, original_quantity INTEGER NOT NULL DEFAULT 0, receipt_storage_key TEXT NOT NULL, receipt_original_name TEXT NOT NULL, receipt_mime_type TEXT NOT NULL, receipt_size INTEGER NOT NULL, customer_language TEXT NOT NULL DEFAULT 'en', consent_version TEXT NOT NULL, consent_at TIMESTAMPTZ NOT NULL, tracking_carrier TEXT, tracking_number TEXT, tracking_url TEXT, internal_note TEXT, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), packaging_at TIMESTAMPTZ, shipped_at TIMESTAMPTZ, completed_at TIMESTAMPTZ, cancelled_at TIMESTAMPTZ)`,
  );
  await pool.query(
    `CREATE TABLE IF NOT EXISTS discount_codes (id UUID PRIMARY KEY, code TEXT NOT NULL, discount_percent INTEGER NOT NULL CHECK(discount_percent BETWEEN 1 AND 100), is_active BOOLEAN NOT NULL DEFAULT TRUE, max_uses INTEGER CHECK(max_uses IS NULL OR max_uses > 0), usage_count INTEGER NOT NULL DEFAULT 0 CHECK(usage_count >= 0), expires_at TIMESTAMPTZ, archived_at TIMESTAMPTZ, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), CHECK(max_uses IS NULL OR max_uses >= usage_count))`,
  );
  await pool.query(
    `CREATE UNIQUE INDEX IF NOT EXISTS discount_codes_code_upper_unique ON discount_codes(UPPER(code))`,
  );
  await pool.query(
    `ALTER TABLE discount_codes ADD COLUMN IF NOT EXISTS scope TEXT NOT NULL DEFAULT 'order', ADD COLUMN IF NOT EXISTS product_ids JSONB NOT NULL DEFAULT '[]'::jsonb`,
  );
  await pool.query(
    `ALTER TABLE checkout_orders ADD COLUMN IF NOT EXISTS discount_code_id UUID REFERENCES discount_codes(id) ON DELETE SET NULL, ADD COLUMN IF NOT EXISTS discount_code TEXT, ADD COLUMN IF NOT EXISTS discount_percent INTEGER, ADD COLUMN IF NOT EXISTS discount_amount_minor INTEGER NOT NULL DEFAULT 0, ADD COLUMN IF NOT EXISTS total_before_discount_minor INTEGER`,
  );
  await pool.query(
    `UPDATE checkout_orders SET total_before_discount_minor=subtotal_minor+shipping_minor WHERE total_before_discount_minor IS NULL`,
  );
  await pool.query(
    `ALTER TABLE checkout_orders ALTER COLUMN total_before_discount_minor SET NOT NULL, ALTER COLUMN receipt_storage_key DROP NOT NULL, ALTER COLUMN receipt_original_name DROP NOT NULL, ALTER COLUMN receipt_mime_type DROP NOT NULL, ALTER COLUMN receipt_size DROP NOT NULL`,
  );
  await pool.query(
    `CREATE TABLE IF NOT EXISTS checkout_order_items (id UUID PRIMARY KEY, order_id UUID NOT NULL REFERENCES checkout_orders(id) ON DELETE CASCADE, product_id TEXT NOT NULL, product_type TEXT NOT NULL, product_name TEXT NOT NULL, selected_options JSONB NOT NULL DEFAULT '{}'::jsonb, quantity INTEGER NOT NULL, unit_price_minor INTEGER NOT NULL, line_total_minor INTEGER NOT NULL, currency TEXT NOT NULL, image_snapshot TEXT, sku TEXT)`,
  );
  await pool.query(
    `ALTER TABLE checkout_order_items ADD COLUMN IF NOT EXISTS regular_unit_price_minor INTEGER, ADD COLUMN IF NOT EXISTS product_discount_percentage NUMERIC(6,2) NOT NULL DEFAULT 0, ADD COLUMN IF NOT EXISTS product_discount_amount_minor INTEGER NOT NULL DEFAULT 0`,
  );
  await pool.query(
    `CREATE TABLE IF NOT EXISTS checkout_order_status_history (id UUID PRIMARY KEY, order_id UUID NOT NULL REFERENCES checkout_orders(id) ON DELETE CASCADE, previous_status TEXT, new_status TEXT NOT NULL, changed_by_admin_id TEXT, internal_note TEXT, customer_notified BOOLEAN NOT NULL DEFAULT FALSE, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW())`,
  );
  await pool.query(`CREATE TABLE IF NOT EXISTS edition_reservations (
    id UUID PRIMARY KEY, edition_group_id TEXT NOT NULL, edition_number INTEGER NOT NULL,
    fourthwall_product_id TEXT NOT NULL, basket_id TEXT, status TEXT NOT NULL DEFAULT 'active',
    expires_at TIMESTAMPTZ NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), sold_at TIMESTAMPTZ
  )`);
  await pool.query(`ALTER TABLE edition_reservations
    ADD COLUMN IF NOT EXISTS limited_collection_id TEXT,
    ADD COLUMN IF NOT EXISTS product_id TEXT,
    ADD COLUMN IF NOT EXISTS order_id TEXT,
    ADD COLUMN IF NOT EXISTS collector_snapshot JSONB,
    ADD COLUMN IF NOT EXISTS edition_size INTEGER,
    ADD COLUMN IF NOT EXISTS purchase_snapshot JSONB,
    ADD COLUMN IF NOT EXISTS purchased_at TIMESTAMPTZ`);
  await pool.query(`CREATE UNIQUE INDEX IF NOT EXISTS edition_reservations_allocated_unit
    ON edition_reservations(edition_group_id,edition_number) WHERE status IN ('active','sold')`);
  await pool.query(
    `CREATE SEQUENCE IF NOT EXISTS event_application_number_seq`,
  );
  await pool.query(
    `CREATE TABLE IF NOT EXISTS event_applications (id UUID PRIMARY KEY, application_number TEXT UNIQUE NOT NULL, event_id TEXT NOT NULL, full_name TEXT NOT NULL, age INTEGER NOT NULL, eligibility_response TEXT NOT NULL, email TEXT NOT NULL, phone TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending', customer_language TEXT NOT NULL DEFAULT 'en', consent_version TEXT NOT NULL, consent_at TIMESTAMPTZ NOT NULL, admin_note TEXT, submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), accepted_at TIMESTAMPTZ, rejected_at TIMESTAMPTZ, cancelled_at TIMESTAMPTZ)`,
  );
  await pool.query(
    `ALTER TABLE event_applications ADD COLUMN IF NOT EXISTS registration_status TEXT NOT NULL DEFAULT 'pending', ADD COLUMN IF NOT EXISTS attendance_status TEXT NOT NULL DEFAULT 'unknown', ADD COLUMN IF NOT EXISTS gender TEXT, ADD COLUMN IF NOT EXISTS attended_at TIMESTAMPTZ`,
  );
  await pool.query(
    `ALTER TABLE event_banner_config ADD COLUMN IF NOT EXISTS booking_open_at TIMESTAMPTZ, ADD COLUMN IF NOT EXISTS booking_close_at TIMESTAMPTZ`,
  );
}

async function calculate(body: any) {
  const market =
    body.market === "international_original"
      ? "international_original"
      : "turkiye";
  const requested = Array.isArray(body.items) ? body.items : [];
  if (!requested.length || requested.length > 30)
    throw new Error("Your basket is empty or invalid.");
  const result = await pool.query(
    "SELECT payload FROM shop_settings WHERE id='primary'",
  );
  const settings = result.rows[0]?.payload;
  if (!settings) throw new Error("The shop catalogue is unavailable.");
  const releaseLocks = await lockedProductIds();
  const currency = market === "turkiye" ? "TRY" : "USD";
  const fx = market === "turkiye" ? await getUsdTryRate() : null;
  const items: any[] = [];
  const seenAceos = new Set<string>();
  let printQuantity = 0,
    framedQuantity = 0,
    originalQuantity = 0;
  const seenOriginals = new Set<string>();
  for (const input of requested) {
    const quantity = Number(input.quantity);
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 20)
      throw new Error("A basket quantity is invalid.");
    const kind =
      input.kind === "original"
        ? "original"
        : input.kind === "aceo"
          ? "aceo"
          : input.kind === "print"
            ? "print"
            : input.kind === "custom-palette"
              ? "custom-palette"
              : input.kind === "ready-palette"
                ? "ready-palette"
                : input.kind === "mail-club"
                  ? "mail-club"
            : "";
    if (["custom-palette", "ready-palette", "mail-club"].includes(kind) && market !== "turkiye")
      throw new Error("This item is currently available in Türkiye only.");
    if (kind === "aceo" && market !== "turkiye")
      throw new Error(
        "ACEO originals are currently available for delivery within Türkiye only.",
      );
    if (!kind || (market === "international_original" && kind !== "original"))
      throw new Error("This item is not eligible for internal checkout.");
    const catalog = kind === "original"
      ? settings.originalProducts
      : kind === "ready-palette"
        ? settings.readyMadePalettes
        : kind === "mail-club"
          ? settings.mailClubEditions
          : settings.printProducts;
    const product = kind === "custom-palette"
      ? settings.paletteSettings?.enabled
        ? { id: "custom-palette", name: "Custom Watercolor Palette", status: "published", available: true, priceMinor: settings.paletteSettings.priceMinor, imageUrl: settings.paletteSettings.coverImage }
        : null
      : catalog?.find((x: any) => x.id === input.productId);
    if (kind === "print" && product && releaseLocks.has(String(product.id)))
      throw new Error(releaseLockedMessage);
    if (
      !product ||
      ["sold", "sold_out", "archived", "draft"].includes(product.status) ||
      product.available === false
    )
      throw new Error("A selected item is no longer available.");
    if (kind === "ready-palette" && (product.status !== "available" || Number(product.stock) < quantity))
      throw new Error("This palette was just collected.");
    if (kind === "mail-club" && (settings.mailClubEnabled === false || !product.enabled || !product.current || product.status !== "published" || Number(product.stock) < quantity))
      throw new Error("This Mail Club edition is no longer available.");
    if (kind === "mail-club") {
      const now = Date.now();
      if ((product.availabilityStart && now < Date.parse(product.availabilityStart)) || (product.availabilityEnd && now >= Date.parse(product.availabilityEnd)))
        throw new Error("This Mail Club edition is closed.");
    }
    if (kind === "custom-palette") {
      const metadata = input.metadata || {};
      const paletteType = settings.paletteSettings.types?.find((entry: any) => entry.id === metadata.paletteType && entry.enabled);
      const username = clean(metadata.tikTokUsername, 30).replace(/^@+/, "");
      if (!paletteType || !/^[A-Za-z0-9._]{1,30}$/.test(username))
        throw new Error("Your custom palette configuration is no longer valid.");
      const live = metadata.colorSelectionMode === "live";
      const colorIds = Array.isArray(metadata.selectedColorIds) ? [...new Set(metadata.selectedColorIds.map((value: unknown) => clean(value, 100)))] : [];
      const validColors = (settings.paletteSettings.colors || []).filter((entry: any) => entry.enabled && entry.paletteType === paletteType.id && colorIds.includes(entry.id));
      if ((!live && (!colorIds.length || validColors.length !== colorIds.length)) || (live && colorIds.length))
        throw new Error("A selected palette colour is no longer available.");
      input.metadata = { paletteType: paletteType.id, paletteTypeName: paletteType.nameEn, colorSelectionMode: live ? "live" : "preselected", selectedColorIds: live ? [] : validColors.map((entry: any) => entry.id), selectedColorNames: live ? [] : validColors.map((entry: any) => entry.nameEn), tikTokUsername: username, customerNote: clean(metadata.customerNote, 500), paletteNotes: clean(metadata.customerNote, 500) };
    }
    if (
      (product.category === "aceo" && kind !== "aceo") ||
      (kind === "aceo" && product.category !== "aceo")
    )
      throw new Error("This product type is invalid for checkout.");
    if (
      kind === "original" &&
      (quantity !== 1 ||
        (market === "turkiye"
          ? product.availableInTurkiye === false
          : product.availableInternationally === false))
    )
      throw new Error("An original is not available for this order.");
    if (kind === "original") {
      if (seenOriginals.has(product.id))
        throw new Error("Only one of each original artwork may be ordered.");
      seenOriginals.add(product.id);
    }
    if (
      kind === "aceo" &&
      (market !== "turkiye" ||
        product.category !== "aceo" ||
        quantity !== 1 ||
        Number(product.inventory) !== 1 ||
        product.availableInTurkiye === false ||
        product.availableInternationally === true)
    )
      throw new Error(
        market !== "turkiye"
          ? "ACEO originals are currently available for delivery within Türkiye only."
          : "This piece was just collected.",
      );
    if (kind === "aceo") {
      if (seenAceos.has(product.id))
        throw new Error("Only one of each ACEO may be ordered.");
      seenAceos.add(product.id);
    }
    if (kind === "print" && product.availableInTurkiye === false)
      throw new Error("A print is not available in Türkiye.");
    let unit = Number(product.priceMinor ?? product.priceUsdCents);
    if (kind === "original" && market === "turkiye") {
      if (!fx?.rate)
        throw new Error("The TRY exchange rate is temporarily unavailable.");
      unit = Math.round(Number(product.priceUsdCents) * fx.rate);
    }
    const salePricing = productSale(unit, kind === "custom-palette" ? settings.paletteSettings.sale : product.sale);
    unit = salePricing.finalPriceMinor;
    if (
      kind === "print" &&
      product.printOptions &&
      input.selectedOptions?.sizeId
    ) {
      const size = product.printOptions.sizes?.find(
        (x: any) => x.id === input.selectedOptions.sizeId && x.available,
      );
      if (!size) throw new Error("A selected print size is unavailable.");
      unit += Number(size.additionalPriceUsdCents || 0);
      if (input.selectedOptions.framing === "framed") {
        if (!product.printOptions.framing?.framedAvailable)
          throw new Error("Framing is unavailable.");
        unit += Number(
          product.printOptions.framing.frameAdditionalPriceUsdCents || 0,
        );
      }
    }
    if (!Number.isInteger(unit) || unit < 0)
      throw new Error("A product price is invalid.");
    if (kind === "print") {
      printQuantity += quantity;
      if (
        product.printOptions &&
        input.selectedOptions?.framing === "framed"
      )
        framedQuantity += quantity;
    }
    else if (kind === "original") originalQuantity += quantity;
    items.push({
      productId: product.id,
      kind,
      name: checkoutItemName(product, kind, input),
      quantity,
      unitPriceMinor: unit,
      lineTotalMinor: unit * quantity,
      selectedOptions: { ...(input.selectedOptions || {}), ...(input.metadata || {}), ...(kind === "mail-club" ? { editionId: product.id, editionTitle: product.title, editionMonth: product.monthYear, editionContents: ["Exclusive print", "Personal letter", "Sticker sheet", "Habit tracker", "Bookmark", "One surprise"] } : {}) },
      image: product.imageUrl || null,
      sku: product.sku || null,
      regularUnitPriceMinor: salePricing.regularPriceMinor,
      productDiscountPercentage: salePricing.discountPercentage,
      productDiscountAmountMinor: salePricing.discountAmountMinor,
      discountCodeEligible: salePricing.discountCodeEligible,
    });
  }
  const subtotalMinor = items.reduce(
    (sum, item) => sum + item.lineTotalMinor,
    0,
  );
  const discountCodeEligibleSubtotalMinor = items.reduce(
    (sum, item) => sum + (item.discountCodeEligible ? item.lineTotalMinor : 0),
    0,
  );
  const shippingMinor = calculateCheckoutShipping({ market, printQuantity, framedQuantity, subtotalMinor });
  return {
    market,
    currency,
    items,
    subtotalMinor,
    shippingMinor,
    grandTotalMinor: subtotalMinor + shippingMinor,
    printQuantity,
    framedQuantity,
    originalQuantity,
    discountCodeEligibleSubtotalMinor,
  };
}

publicRouter.post("/quote", limited, async (req, res) => {
  try {
    await ensureSchema();
    const quote = await calculate(req.body);
    const discount = req.body?.discountCode
      ? await getValidDiscount(req.body.discountCode, quote.market)
      : null;
    return res.json(applyDiscount(quote, discount));
  } catch (error) {
    return res.status(error instanceof DiscountCodeError ? 422 : 400).json({
      error:
        error instanceof Error
          ? error.message
          : "Checkout could not be calculated.",
      reason: error instanceof DiscountCodeError ? error.reason : undefined,
    });
  }
});
publicRouter.post("/discount/validate", limited, async (req, res) => {
  try {
    await ensureSchema();
    if (!normalizeDiscountCode(req.body?.code))
      return res.status(400).json({
        error: "Enter a discount code first.",
        reason: "blank",
      });
    const quote = await calculate(req.body);
    const discount = await getValidDiscount(req.body.code, quote.market);
    return res.json({ valid: true, ...applyDiscount(quote, discount) });
  } catch (error) {
    if (error instanceof DiscountCodeError)
      return res
        .status(422)
        .json({ error: error.message, reason: error.reason });
    req.log.error({ error }, "Discount validation failed");
    return res.status(500).json({
      error: "We couldn't check that code right now. Please try again.",
      reason: "network",
    });
  }
});
publicRouter.get("/bank/:currency", limited, async (req, res) => {
  try {
    await ensureSchema();
    const currency = req.params.currency === "USD" ? "USD" : "TRY";
    const result = await pool.query(
      "SELECT account_holder, bank_name, iban, swift_bic, branch_info, instructions FROM bank_transfer_settings WHERE currency=$1 AND enabled=TRUE",
      [currency],
    );
    if (!result.rows[0])
      return res
        .status(503)
        .json({ error: `${currency} bank transfer is not configured yet.` });
    return res.json(result.rows[0]);
  } catch {
    return res
      .status(500)
      .json({ error: "Bank instructions could not be loaded." });
  }
});
publicRouter.post(
  "/orders",
  limited,
  upload.single("receipt"),
  async (req, res) => {
    const client = await pool.connect();
    let storageKey = "";
    try {
      await ensureSchema();
      const body = JSON.parse(clean(req.body.payload, 50_000));
      const file = req.file;
      const fullName = clean(body.fullName, 120),
        email = clean(body.email, 254).toLowerCase(),
        phone = clean(body.phone, 20),
        countryCode = clean(body.countryCode, 2).toUpperCase();
      if (
        !fullName ||
        !emailValid(email) ||
        !phoneValid(phone) ||
        !body.consent
      )
        return res.status(400).json({
          error: "Complete all required contact details and consent.",
        });
      if (
        body.market === "turkiye" &&
        (countryCode !== "TR" ||
          !/^\d{5}$/.test(clean(body.postalCode, 5)) ||
          !clean(body.province, 80) ||
          !clean(body.district, 80))
      )
        return res.status(400).json({
          error:
            "Choose a Turkish province and enter a valid district and five-digit postal code.",
        });
      if (body.market === "international_original" && countryCode === "US")
        return res.status(400).json({
          error:
            "Original paintings are currently not available for delivery to the United States.",
        });
      if (!clean(body.address, 1000) || !clean(body.city, 100))
        return res
          .status(400)
          .json({ error: "A complete delivery address is required." });
      const baseQuote = await calculate(body);
      const previewDiscount = body.discountCode
        ? await getValidDiscount(body.discountCode, baseQuote.market)
        : null;
      const previewQuote = applyDiscount(baseQuote, previewDiscount);
      if (
        previewQuote.grandTotalMinor > 0 &&
        (!file || !accepted.has(file.mimetype) || !signatureOkay(file))
      )
        return res.status(400).json({
          error: "Upload a valid JPG, PNG, WebP or PDF receipt under 10 MB.",
        });
      if (file && (!accepted.has(file.mimetype) || !signatureOkay(file)))
        return res.status(400).json({
          error: "Upload a valid JPG, PNG, WebP or PDF receipt under 10 MB.",
        });
      const idempotency = clean(body.idempotencyKey, 100);
      if (!/^[a-zA-Z0-9-]{16,100}$/.test(idempotency))
        return res.status(400).json({
          error: "Checkout session is invalid. Refresh and try again.",
        });
      const duplicate = await pool.query(
        "SELECT order_number FROM checkout_orders WHERE idempotency_key=$1",
        [idempotency],
      );
      if (duplicate.rows[0])
        return res.json({
          orderNumber: duplicate.rows[0].order_number,
          duplicate: true,
        });
      if (file) {
        await mkdir(receiptDir, { recursive: true });
        storageKey = `${randomUUID()}.bin`;
        await writeFile(path.join(receiptDir, storageKey), file.buffer, {
          mode: 0o600,
        });
      }
      await client.query("BEGIN");
      await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [
        idempotency,
      ]);
      const transactionDuplicate = await client.query(
        "SELECT order_number FROM checkout_orders WHERE idempotency_key=$1",
        [idempotency],
      );
      if (transactionDuplicate.rows[0]) {
        await client.query("ROLLBACK");
        return res.json({
          orderNumber: transactionDuplicate.rows[0].order_number,
          duplicate: true,
        });
      }
      let discount: any = null;
      if (body.discountCode) {
        const normalizedCode = normalizeDiscountCode(body.discountCode);
        discount = (
          await client.query(
            `UPDATE discount_codes SET usage_count=usage_count+1,updated_at=NOW() WHERE UPPER(code)=UPPER($1) AND archived_at IS NULL AND is_active=TRUE AND (expires_at IS NULL OR expires_at>NOW()) AND (max_uses IS NULL OR usage_count<max_uses) RETURNING *`,
            [normalizedCode],
          )
        ).rows[0];
        if (!discount)
          await getValidDiscount(normalizedCode, baseQuote.market, client);
      }
      const quote = applyDiscount(baseQuote, discount);
      const lockedSettingsResult = await client.query(
        "SELECT payload FROM shop_settings WHERE id='primary' FOR UPDATE",
      );
      const lockedSettings = lockedSettingsResult.rows[0]?.payload;
      const activeReleases = await client.query<{ product_id: string }>(
        `SELECT p.product_id FROM product_drop_products p JOIN product_drops d ON d.id=p.drop_id
          WHERE d.status='cancelled' OR (d.status='published' AND d.release_at > now())`,
      );
      const releaseIds = new Set(activeReleases.rows.map((entry) => entry.product_id));
      if (quote.items.some((item) => item.kind === "print" && releaseIds.has(item.productId)))
        throw new Error(releaseLockedMessage);
      for (const item of quote.items.filter((entry) => entry.kind === "aceo")) {
        const product = lockedSettings?.printProducts?.find(
          (entry: any) => entry.id === item.productId,
        );
        if (
          !product ||
          product.category !== "aceo" ||
          Number(product.inventory) !== 1 ||
          product.available === false ||
          ["sold", "sold_out", "archived", "draft"].includes(product.status)
        )
          throw new Error(
            "This piece was just collected. Someone completed their order before you.",
          );
      }
      for (const item of quote.items.filter((entry) => ["ready-palette", "mail-club"].includes(entry.kind))) {
        const list = item.kind === "ready-palette" ? lockedSettings?.readyMadePalettes : lockedSettings?.mailClubEditions;
        const product = list?.find((entry: any) => entry.id === item.productId);
        const active = item.kind === "ready-palette"
          ? product?.status === "available"
          : product?.enabled && product?.current && product?.status === "published" && (!product.availabilityStart || Date.now() >= Date.parse(product.availabilityStart)) && (!product.availabilityEnd || Date.now() < Date.parse(product.availabilityEnd));
        if (!product || !active || Number(product.stock) < item.quantity)
          throw new Error(item.kind === "ready-palette" ? "This palette was just collected. Someone completed their order before you." : "This Mail Club edition has just sold out.");
      }
      for (const item of quote.items.filter((entry) => entry.kind === "custom-palette")) {
        const configuration = item.selectedOptions || {};
        const type = lockedSettings?.paletteSettings?.types?.find((entry: any) => entry.id === configuration.paletteType && entry.enabled);
        const colorIds = Array.isArray(configuration.selectedColorIds) ? configuration.selectedColorIds : [];
        const validColors = (lockedSettings?.paletteSettings?.colors || []).filter((entry: any) => entry.enabled && entry.paletteType === type?.id && colorIds.includes(entry.id));
        if (!lockedSettings?.paletteSettings?.enabled || !type || (configuration.colorSelectionMode !== "live" && (!colorIds.length || validColors.length !== colorIds.length)) || (configuration.colorSelectionMode === "live" && colorIds.length))
          throw new Error("Your custom palette options changed. Return to the palette page and choose again.");
      }
      const seq = await client.query(
        "SELECT nextval('checkout_order_number_seq') AS value",
      );
      const year = new Date().getFullYear();
      const number = `AR-${year}-${String(seq.rows[0].value).padStart(6, "0")}`;
      const reference = `PAY-${idempotency.slice(0, 8).toUpperCase()}`;
      const orderId = randomUUID();
      for (const item of quote.items.filter((entry) => entry.selectedOptions?.limitedEditionId)) {
        if (item.quantity !== 1) throw new Error("Limited editions are restricted to one per order.");
        const group = lockedSettings?.limitedEditionGroups?.find((entry: any) => entry.id === item.selectedOptions.limitedEditionId);
        const collection = lockedSettings?.weeklyLimitedCollections?.find((entry: any) => entry.editionGroupIds?.includes(group?.id));
        const deadline = Date.parse(collection?.endAt || group?.releaseEnd || "");
        if (!group || group.productId !== item.productId || group.editionEnabled === false || ["closed", "archived"].includes(group.status) || (Number.isFinite(deadline) && Date.now() >= deadline))
          throw new Error("This limited edition is no longer available.");
        await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [group.id]);
        await client.query("UPDATE edition_reservations SET status='expired' WHERE edition_group_id=$1 AND status='active' AND expires_at<=NOW()", [group.id]);
        const allocated = await client.query("SELECT edition_number FROM edition_reservations WHERE edition_group_id=$1 AND status IN ('active','sold') FOR UPDATE", [group.id]);
        const unavailable = new Set(allocated.rows.map((row) => Number(row.edition_number)));
        const unit = (group.units || []).filter((entry: any) => entry.status === "available").sort((a: any, b: any) => Number(a.editionNumber) - Number(b.editionNumber)).find((entry: any) => !unavailable.has(Number(entry.editionNumber)));
        if (!unit) throw new Error("This edition was just collected. No copies remain.");
        const snapshot = { limitedCollectionId: collection?.id || null, limitedEditionId: group.id, productId: item.productId, editionNumber: Number(unit.editionNumber), editionSize: Number(group.editionSize), orderId, purchaseTimestamp: new Date().toISOString() };
        await client.query(
          `INSERT INTO edition_reservations(id,edition_group_id,edition_number,fourthwall_product_id,basket_id,status,expires_at,sold_at,limited_collection_id,product_id,order_id,collector_snapshot,edition_size,purchase_snapshot,purchased_at)
           VALUES($1,$2,$3,'local',$4,'sold',NOW(),NOW(),$5,$6,$7,$8::jsonb,$9,$10::jsonb,NOW())`,
          [randomUUID(), group.id, Number(unit.editionNumber), idempotency, collection?.id || null, item.productId, orderId, JSON.stringify({ fullName, email, phone, countryCode }), Number(group.editionSize), JSON.stringify(snapshot)],
        );
        item.selectedOptions = { ...item.selectedOptions, ...snapshot };
      }
      const savedOrder = (
        await client.query(
          `INSERT INTO checkout_orders(id,order_number,payment_reference,idempotency_key,market,currency,status,customer_full_name,customer_email,customer_phone,country_code,country_name,province_or_region,district,city,postal_code,address_line,delivery_notes,subtotal_minor,shipping_minor,total_before_discount_minor,discount_code_id,discount_code,discount_percent,discount_amount_minor,grand_total_minor,print_quantity,original_quantity,receipt_storage_key,receipt_original_name,receipt_mime_type,receipt_size,customer_language,consent_version,consent_at) VALUES($1,$2,$3,$4,$5,$6,'pending',$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27,$28,$29,$30,$31,$32,'checkout-v1',NOW()) RETURNING subtotal_minor,shipping_minor,discount_code,discount_percent,discount_amount_minor,grand_total_minor,currency`,
          [
            orderId,
            number,
            reference,
            idempotency,
            quote.market,
            quote.currency,
            fullName,
            email,
            phone,
            countryCode,
            clean(body.countryName, 100),
            clean(body.province, 100) || null,
            clean(body.district, 100) || null,
            clean(body.city, 100),
            clean(body.postalCode, 20),
            clean(body.address, 1000),
            clean(body.deliveryNotes, 500) || null,
            quote.subtotalMinor,
            quote.shippingMinor,
            quote.totalBeforeDiscountMinor,
            discount?.id || null,
            quote.discountCode,
            quote.discountPercent || null,
            quote.discountAmountMinor,
            quote.grandTotalMinor,
            quote.printQuantity,
            quote.originalQuantity,
            storageKey || null,
            file?.originalname.slice(0, 255) || null,
            file?.mimetype || null,
            file?.size || null,
            body.language === "tr" ? "tr" : "en",
          ],
        )
      ).rows[0];
      for (const item of quote.items)
        await client.query(
          `INSERT INTO checkout_order_items(id,order_id,product_id,product_type,product_name,selected_options,quantity,unit_price_minor,line_total_minor,currency,image_snapshot,sku,regular_unit_price_minor,product_discount_percentage,product_discount_amount_minor) VALUES($1,$2,$3,$4,$5,$6::jsonb,$7,$8,$9,$10,$11,$12,$13,$14,$15)`,
          [
            randomUUID(),
            orderId,
            item.productId,
            item.kind,
            item.name,
            JSON.stringify(item.selectedOptions),
            item.quantity,
            item.unitPriceMinor,
            item.lineTotalMinor,
            quote.currency,
            item.image,
            item.sku,
            item.regularUnitPriceMinor,
            item.productDiscountPercentage,
            item.productDiscountAmountMinor,
          ],
        );
      await client.query(
        "INSERT INTO checkout_order_status_history(id,order_id,new_status,customer_notified) VALUES($1,$2,'pending',FALSE)",
        [randomUUID(), orderId],
      );
      if (quote.items.some((item) => ["original", "aceo", "ready-palette", "mail-club"].includes(item.kind))) {
        const originalIds = new Set(
          quote.items
            .filter((x) => x.kind === "original")
            .map((x) => x.productId),
        );
        const aceoIds = new Set(
          quote.items.filter((x) => x.kind === "aceo").map((x) => x.productId),
        );
        lockedSettings.originalProducts = lockedSettings.originalProducts.map(
          (p: any) =>
            originalIds.has(p.id)
              ? {
                  ...p,
                  status: "sold_out",
                  available: false,
                  updatedAt: new Date().toISOString(),
                }
              : p,
        );
        lockedSettings.printProducts = lockedSettings.printProducts.map(
          (p: any) =>
            aceoIds.has(p.id)
              ? {
                  ...p,
                  inventory: 0,
                  status: "sold_out",
                  available: false,
                  updatedAt: new Date().toISOString(),
                }
              : p,
        );
        for (const item of quote.items.filter((entry) => ["ready-palette", "mail-club"].includes(entry.kind))) {
          const key = item.kind === "ready-palette" ? "readyMadePalettes" : "mailClubEditions";
          lockedSettings[key] = lockedSettings[key].map((product: any) => {
            if (product.id !== item.productId) return product;
            const stock = product.stock - item.quantity;
            return { ...product, stock, ...(stock === 0 ? { status: item.kind === "ready-palette" ? "sold" : "sold_out" } : {}) };
          });
        }
        await client.query(
          "UPDATE shop_settings SET payload=$1::jsonb,updated_at=NOW() WHERE id='primary'",
          [JSON.stringify(lockedSettings)],
        );
      }
      await client.query("COMMIT");
      const rows = quote.items
        .map((i) => {
          const productDiscount = i.productDiscountPercentage > 0
            ? `<br><span style="color:#756b70;text-decoration:line-through">${escapeHtml(formatMoney(i.regularUnitPriceMinor, quote.currency))}</span> · ${escapeHtml(String(i.productDiscountPercentage))}% product discount<br><strong>Paid: ${escapeHtml(formatMoney(i.unitPriceMinor, quote.currency))}</strong>`
            : `<br><strong>${escapeHtml(formatMoney(i.unitPriceMinor, quote.currency))}</strong>`;
          return `<li>${escapeHtml(i.name)} × ${i.quantity}${productDiscount}${i.selectedOptions?.paletteTypeName ? `<br><strong>Palette type:</strong> ${escapeHtml(String(i.selectedOptions.paletteTypeName))}` : ""}${i.selectedOptions?.colorSelectionMode ? `<br><strong>Colour selection:</strong> ${i.selectedOptions.colorSelectionMode === "live" ? "To be chosen during TikTok Live" : escapeHtml((i.selectedOptions.selectedColorNames || []).join(", "))}` : ""}${i.selectedOptions?.paletteNotes ? `<br><strong>Customer note:</strong> ${escapeHtml(String(i.selectedOptions.paletteNotes))}` : ""}${i.selectedOptions?.tikTokUsername ? `<br><strong>TikTok:</strong> @${escapeHtml(String(i.selectedOptions.tikTokUsername))}` : ""}${i.selectedOptions?.editionTitle ? `<br><strong>Edition:</strong> ${escapeHtml(String(i.selectedOptions.editionTitle))}` : ""}</li>`;
        })
        .join("");
      const total = formatMoney(
        savedOrder.grand_total_minor,
        savedOrder.currency,
      );
      const subtotal = formatMoney(
        savedOrder.subtotal_minor,
        savedOrder.currency,
      );
      const shipping = formatMoney(
        savedOrder.shipping_minor,
        savedOrder.currency,
      );
      const discountAmount = formatMoney(
        savedOrder.discount_amount_minor,
        savedOrder.currency,
      );
      const discountSummary = savedOrder.discount_code
        ? `<p>Discount (${escapeHtml(savedOrder.discount_code)}, ${savedOrder.discount_percent}%): <strong>−${escapeHtml(discountAmount)}</strong></p>`
        : "";
      const paymentBreakdown = `<p>Order subtotal: ${escapeHtml(subtotal)}</p><p>Shipping: ${escapeHtml(shipping)}</p>${discountSummary}<p><strong>Order total: ${escapeHtml(total)}</strong></p>`;
      const customPaletteOrder = quote.items.some((item) => item.kind === "custom-palette");
      void sendEmail({
        to: email,
        subject: customPaletteOrder ? `Your custom palette order is in · ${number}` : `We received your Aeda Art order · ${number}`,
        html: emailShell(
          `<h1>${customPaletteOrder ? "Your custom palette order is in." : "Your order has been received"}</h1><p><strong>${number}</strong> ${savedOrder.grand_total_minor === 0 ? "is fully discounted. No payment is required." : "is awaiting payment verification."}</p><ul>${rows}</ul>${paymentBreakdown}<p>${customPaletteOrder ? "Thank you. Aida will review your request and begin preparing your palette after the payment review." : savedOrder.grand_total_minor === 0 ? "Aida can begin preparing your order." : "Aida will review your transfer receipt before preparing the order."}</p>`,
        ),
      }).catch((err) => req.log.error({ err, number }, "Order email failed"));
      void sendEmail({
        to: process.env.ORDER_NOTIFICATION_EMAIL || OWNER_EMAIL,
        subject:
          customPaletteOrder
            ? `NEW CUSTOM PALETTE ORDER · ${number}`
            : savedOrder.grand_total_minor === 0
            ? `New zero-total order — ${number}`
            : `New order awaiting review — ${number}`,
        html: emailShell(
          `<h1>${customPaletteOrder ? "NEW CUSTOM PALETTE ORDER" : savedOrder.grand_total_minor === 0 ? "New zero-total order" : "New order awaiting review"}</h1><p>${escapeHtml(fullName)} · ${escapeHtml(email)} · ${escapeHtml(phone)}</p><p>${escapeHtml(clean(body.address, 1000))}</p><ul>${rows}</ul>${paymentBreakdown}<p><a href="${escapeHtml((process.env.PUBLIC_SITE_URL || "https://www.aedaart.com") + `/admin/orders`)}">Open secure admin orders</a></p>`,
        ),
      }).catch((err) =>
        req.log.error({ err, number }, "Owner order email failed"),
      );
      return res.status(201).json({ orderNumber: number });
    } catch (error) {
      await client.query("ROLLBACK").catch(() => {});
      req.log.error({ error }, "Checkout order failed");
      if (error instanceof DiscountCodeError)
        return res.status(409).json({
          error: error.message,
          reason: error.reason,
          discountInvalid: true,
        });
      const isDatabaseError = Boolean(
        error && typeof error === "object" && "code" in error,
      );
      return res.status(isDatabaseError ? 500 : 400).json({
        error: isDatabaseError
          ? "We could not submit your order just now. Please try again."
          : error instanceof Error
            ? error.message
            : "Order could not be submitted.",
      });
    } finally {
      client.release();
    }
  },
);
publicRouter.get("/orders/:number", limited, async (req, res) => {
  try {
    await ensureSchema();
    const result = await pool.query(
      "SELECT order_number,status,currency,grand_total_minor,customer_email,country_name,city,created_at FROM checkout_orders WHERE order_number=$1",
      [req.params.number],
    );
    if (!result.rows[0])
      return res.status(404).json({ error: "Order not found" });
    const row = result.rows[0];
    row.customer_email = row.customer_email.replace(
      /^(.{1,2}).*(@.*)$/,
      "$1•••$2",
    );
    return res.json(row);
  } catch {
    return res.status(500).json({ error: "Order could not be loaded" });
  }
});
publicRouter.get("/events/:id", limited, async (req, res) => {
  await ensureSchema();
  const result = await pool.query(
    "SELECT id,title_en,title_tr,event_start_at,timezone,location_text_en,location_text_tr,audience,total_capacity,status,enabled,display_end_at FROM event_banner_config WHERE id=$1",
    [req.params.id],
  );
  if (!result.rows[0])
    return res.status(404).json({ error: "Event not found" });
  return res.json(result.rows[0]);
});
publicRouter.post("/events/:id/applications", limited, async (req, res) => {
  try {
    await ensureSchema();
    const b = req.body || {},
      fullName = clean(b.fullName, 120),
      email = clean(b.email, 254).toLowerCase(),
      phone = clean(b.phone, 20),
      age = Number(b.age);
    if (
      !fullName ||
      !emailValid(email) ||
      !phoneValid(phone) ||
      !Number.isInteger(age) ||
      age < 16 ||
      age > 100 ||
      !b.consent ||
      !clean(b.eligibilityResponse, 40)
    )
      return res
        .status(400)
        .json({ error: "Complete all required application fields." });
    const event = (
      await pool.query("SELECT * FROM event_banner_config WHERE id=$1", [
        req.params.id,
      ])
    ).rows[0];
    if (
      !event ||
      !event.enabled ||
      !["active", "scheduled", "booking_open"].includes(event.status) ||
      (event.booking_open_at && new Date(event.booking_open_at) > new Date()) ||
      new Date(
        event.booking_close_at || event.display_end_at || event.event_start_at,
      ) <= new Date() ||
      new Date(event.event_start_at) <= new Date()
    )
      return res
        .status(409)
        .json({ error: "Applications for this event are closed." });
    if (
      event.audience === "girls_only" &&
      b.eligibilityResponse !== "women_only"
    )
      return res.status(400).json({
        error:
          "Please confirm that you meet this event’s stated eligibility requirement.",
      });
    const seq = await pool.query(
        "SELECT nextval('event_application_number_seq') value",
      ),
      number = `EV-${new Date().getFullYear()}-${String(seq.rows[0].value).padStart(6, "0")}`,
      id = randomUUID();
    await pool.query(
      `INSERT INTO event_applications(id,application_number,event_id,full_name,age,eligibility_response,email,phone,status,registration_status,attendance_status,customer_language,consent_version,consent_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,'pending','pending','unknown',$9,'event-v1',NOW())`,
      [
        id,
        number,
        event.id,
        fullName,
        age,
        b.eligibilityResponse,
        email,
        phone,
        b.language === "tr" ? "tr" : "en",
      ],
    );
    void sendEmail({
      to: email,
      subject: "We received your event application",
      html: emailShell(
        `<h1>Your application has been received</h1><p><strong>${escapeHtml(number)}</strong> is currently pending. Submission does not guarantee a place.</p><p>Aida will review it and contact you when your place is confirmed.</p>`,
      ),
    }).catch(() => {});
    void sendEmail({
      to: process.env.EVENT_NOTIFICATION_EMAIL || OWNER_EMAIL,
      subject: `New event applicant — ${number}`,
      html: emailShell(
        `<h1>New event application</h1><p>${escapeHtml(fullName)} · age ${age} · ${escapeHtml(email)} · ${escapeHtml(phone)}</p><p>Event: ${escapeHtml(event.title_en)}</p>`,
      ),
    }).catch(() => {});
    return res
      .status(201)
      .json({ applicationNumber: number, status: "pending" });
  } catch (error) {
    return res.status(400).json({
      error:
        error instanceof Error
          ? error.message
          : "Application could not be submitted.",
    });
  }
});

adminCheckoutRouter.use(requireAdmin);
adminCheckoutRouter.get("/discount-codes", async (_req, res) => {
  await ensureSchema();
  const [result, settingsResult] = await Promise.all([
    pool.query("SELECT * FROM discount_codes WHERE archived_at IS NULL ORDER BY created_at DESC"),
    pool.query("SELECT payload FROM shop_settings WHERE id='primary'"),
  ]);
  const settings = settingsResult.rows[0]?.payload || {};
  const products = [
    ...(settings.printProducts || []).map((product: any) => ({ id: product.id, selectionId: discountProductRef(product.category === "aceo" ? "aceo" : "print", product.id), entityType: product.category === "aceo" ? "aceo" : "print", name: product.name || product.title || "Untitled print", kind: product.category === "aceo" ? "ACEO" : "Print" })),
    ...(settings.originalProducts || []).map((product: any) => ({ id: product.id, selectionId: discountProductRef("original", product.id), entityType: "original", name: product.name || product.title || "Untitled original", kind: "Original" })),
    ...(settings.readyMadePalettes || []).map((product: any) => ({ id: product.id, selectionId: discountProductRef("ready-palette", product.id), entityType: "ready_palette", name: product.name || product.title || "Watercolour palette", kind: "Ready-made palette" })),
    ...(settings.mailClubEditions || []).map((product: any) => ({ id: product.id, selectionId: discountProductRef("mail-club", product.id), entityType: "mail_club", name: product.title || product.name || "Mail Club", kind: "Mail Club" })),
    ...(settings.paletteSettings?.enabled ? [{ id: "custom-palette", selectionId: discountProductRef("custom-palette", "custom-palette"), entityType: "custom_palette", name: "Custom Watercolor Palette", kind: "Custom palette" }] : []),
  ];
  return res.json({ discountCodes: result.rows, products });
});
adminCheckoutRouter.post("/discount-codes", async (req, res) => {
  await ensureSchema();
  const code = normalizeDiscountCode(req.body?.code);
  const discountPercent = Number(req.body?.discountPercent);
  const maxUses =
    req.body?.maxUses === null || req.body?.maxUses === ""
      ? null
      : Number(req.body?.maxUses);
  const scope = req.body?.scope === "products" ? "products" : "order";
  const productIds = Array.isArray(req.body?.productIds)
    ? [...new Set(req.body.productIds.map((value: unknown) => clean(value, 200)).filter(Boolean))]
    : [];
  if (!code || !isDiscountCodeFormatValid(code))
    return res.status(400).json({
      error: "Use only letters, numbers and hyphens in the discount code.",
    });
  if (
    !Number.isInteger(discountPercent) ||
    discountPercent < 1 ||
    discountPercent > 100
  )
    return res
      .status(400)
      .json({ error: "Discount percentage must be between 1 and 100." });
  if (maxUses !== null && (!Number.isInteger(maxUses) || maxUses < 1))
    return res
      .status(400)
      .json({ error: "Maximum uses must be a positive whole number." });
  if (scope === "products" && !productIds.length)
    return res.status(400).json({ error: "Select at least one product for this discount code." });
  const expiresAt = req.body?.expiresAt
    ? `${clean(req.body.expiresAt, 10)}T23:59:59+03:00`
    : null;
  try {
    const result = await pool.query(
      `INSERT INTO discount_codes(id,code,discount_percent,is_active,max_uses,expires_at,scope,product_ids) VALUES($1,$2,$3,$4,$5,$6,$7,$8::jsonb) RETURNING *`,
      [
        randomUUID(),
        code,
        discountPercent,
        req.body?.isActive !== false,
        maxUses,
        expiresAt,
        scope,
        JSON.stringify(scope === "products" ? productIds : []),
      ],
    );
    return res.status(201).json({ discountCode: result.rows[0] });
  } catch (error: any) {
    if (error?.code === "23505")
      return res
        .status(409)
        .json({ error: "That discount code already exists." });
    throw error;
  }
});
adminCheckoutRouter.put("/discount-codes/:id", async (req, res) => {
  await ensureSchema();
  const current = (
    await pool.query("SELECT * FROM discount_codes WHERE id=$1", [
      req.params.id,
    ])
  ).rows[0];
  if (!current || current.archived_at)
    return res.status(404).json({ error: "Discount code not found." });
  const discountPercent = Number(req.body?.discountPercent);
  const maxUses =
    req.body?.maxUses === null || req.body?.maxUses === ""
      ? null
      : Number(req.body?.maxUses);
  const scope = req.body?.scope === "products" ? "products" : "order";
  const productIds = Array.isArray(req.body?.productIds)
    ? [...new Set(req.body.productIds.map((value: unknown) => clean(value, 200)).filter(Boolean))]
    : [];
  if (
    !Number.isInteger(discountPercent) ||
    discountPercent < 1 ||
    discountPercent > 100
  )
    return res
      .status(400)
      .json({ error: "Discount percentage must be between 1 and 100." });
  if (
    maxUses !== null &&
    (!Number.isInteger(maxUses) || maxUses < Number(current.usage_count))
  )
    return res.status(400).json({
      error: `This code has already been used ${current.usage_count} times. The usage limit cannot be lower than ${current.usage_count}.`,
    });
  if (scope === "products" && !productIds.length)
    return res.status(400).json({ error: "Select at least one product for this discount code." });
  const expiresAt = req.body?.expiresAt
    ? `${clean(req.body.expiresAt, 10)}T23:59:59+03:00`
    : null;
  const result = await pool.query(
    `UPDATE discount_codes SET discount_percent=$1,is_active=$2,max_uses=$3,expires_at=$4,scope=$5,product_ids=$6::jsonb,updated_at=NOW() WHERE id=$7 RETURNING *`,
    [
      discountPercent,
      Boolean(req.body?.isActive),
      maxUses,
      expiresAt,
      scope,
      JSON.stringify(scope === "products" ? productIds : []),
      req.params.id,
    ],
  );
  return res.json({ discountCode: result.rows[0] });
});
adminCheckoutRouter.delete("/discount-codes/:id", async (req, res) => {
  await ensureSchema();
  const current = (
    await pool.query("SELECT * FROM discount_codes WHERE id=$1", [
      req.params.id,
    ])
  ).rows[0];
  if (!current || current.archived_at)
    return res.status(404).json({ error: "Discount code not found." });
  if (Number(current.usage_count) > 0) {
    const result = await pool.query(
      "UPDATE discount_codes SET is_active=FALSE,archived_at=NOW(),updated_at=NOW() WHERE id=$1 RETURNING *",
      [req.params.id],
    );
    return res.json({ archived: true, discountCode: result.rows[0] });
  }
  await pool.query("DELETE FROM discount_codes WHERE id=$1", [req.params.id]);
  return res.json({ deleted: true });
});
adminCheckoutRouter.get("/orders", async (_req, res) => {
  await ensureSchema();
  const result = await pool.query(
    `SELECT o.*,COALESCE(json_agg(i.*) FILTER (WHERE i.id IS NOT NULL),'[]') items FROM checkout_orders o LEFT JOIN checkout_order_items i ON i.order_id=o.id GROUP BY o.id ORDER BY o.created_at DESC`,
  );
  res.json({ orders: result.rows });
});
adminCheckoutRouter.get("/orders/:id/receipt", async (req, res) => {
  const result = await pool.query(
    "SELECT receipt_storage_key,receipt_original_name,receipt_mime_type FROM checkout_orders WHERE id=$1",
    [req.params.id],
  );
  if (!result.rows[0]) return res.status(404).end();
  const row = result.rows[0];
  if (!row.receipt_storage_key) return res.status(404).end();
  res
    .type(row.receipt_mime_type)
    .setHeader(
      "Content-Disposition",
      `inline; filename*=UTF-8''${encodeURIComponent(row.receipt_original_name)}`,
    );
  return res.send(
    await readFile(path.join(receiptDir, row.receipt_storage_key)),
  );
});
adminCheckoutRouter.patch("/orders/:id/status", async (req, res) => {
  const next = clean(req.body?.status, 20);
  if (
    !["pending", "packaging", "shipped", "completed", "cancelled"].includes(
      next,
    )
  )
    return res.status(400).json({ error: "Invalid status" });
  const current = await pool.query(
    "SELECT * FROM checkout_orders WHERE id=$1",
    [req.params.id],
  );
  if (!current.rows[0])
    return res.status(404).json({ error: "Order not found" });
  const previous = current.rows[0].status;
  if (previous === next)
    return res.json({ order: current.rows[0], emailSent: false });
  const result = await pool.query(
    `UPDATE checkout_orders SET status=$1,tracking_carrier=$2,tracking_number=$3,tracking_url=$4,internal_note=$5,updated_at=NOW(),packaging_at=CASE WHEN $1='packaging' THEN NOW() ELSE packaging_at END,shipped_at=CASE WHEN $1='shipped' THEN NOW() ELSE shipped_at END,completed_at=CASE WHEN $1='completed' THEN NOW() ELSE completed_at END,cancelled_at=CASE WHEN $1='cancelled' THEN NOW() ELSE cancelled_at END WHERE id=$6 RETURNING *`,
    [
      next,
      clean(req.body.trackingCarrier, 100) || null,
      clean(req.body.trackingNumber, 100) || null,
      clean(req.body.trackingUrl, 500) || null,
      clean(req.body.internalNote, 1000) || null,
      req.params.id,
    ],
  );
  await pool.query(
    "INSERT INTO checkout_order_status_history(id,order_id,previous_status,new_status,changed_by_admin_id,internal_note) VALUES($1,$2,$3,$4,'admin',$5)",
    [
      randomUUID(),
      req.params.id,
      previous,
      next,
      clean(req.body.internalNote, 1000) || null,
    ],
  );
  const order = result.rows[0];
  const subjects: any = {
    packaging: "Your order is being prepared",
    shipped: "Your order is on its way",
    completed: "Your order is complete",
    cancelled: "An update about your order",
  };
  if (subjects[next])
    void sendEmail({
      to: order.customer_email,
      subject: `${subjects[next]} — ${order.order_number}`,
      html: emailShell(
        `<h1>${escapeHtml(subjects[next])}</h1><p>Order <strong>${escapeHtml(order.order_number)}</strong> is now ${escapeHtml(next)}.</p>${next === "shipped" && order.tracking_number ? `<p>Tracking: ${escapeHtml(order.tracking_carrier || "")} ${escapeHtml(order.tracking_number)}</p>` : ""}`,
      ),
    }).catch(() => {});
  return res.json({ order, emailSent: Boolean(subjects[next]) });
});
adminCheckoutRouter.get("/bank", async (_req, res) => {
  await ensureSchema();
  res.json({
    accounts: (
      await pool.query("SELECT * FROM bank_transfer_settings ORDER BY currency")
    ).rows,
  });
});
adminCheckoutRouter.get("/event-applications", async (_req, res) => {
  await ensureSchema();
  const result = await pool.query(
    "SELECT * FROM event_applications ORDER BY created_at DESC",
  );
  res.json({ applications: result.rows });
});
adminCheckoutRouter.patch(
  "/event-applications/:id/status",
  async (req, res) => {
    await ensureSchema();
    const next = clean(req.body?.status, 20);
    if (
      ![
        "pending",
        "accepted",
        "waitlisted",
        "rejected",
        "cancelled",
        "attended",
      ].includes(next)
    )
      return res.status(400).json({ error: "Invalid application status" });
    const current = (
      await pool.query(
        "SELECT a.*,e.total_capacity,e.title_en FROM event_applications a JOIN event_banner_config e ON e.id=a.event_id WHERE a.id=$1",
        [req.params.id],
      )
    ).rows[0];
    if (!current)
      return res.status(404).json({ error: "Application not found" });
    if (next === "accepted" && current.status !== "accepted") {
      const accepted = Number(
        (
          await pool.query(
            "SELECT COUNT(*) count FROM event_applications WHERE event_id=$1 AND status IN ('accepted','attended')",
            [current.event_id],
          )
        ).rows[0].count,
      );
      const legacy = Number(
        (
          await pool.query(
            "SELECT COALESCE(SUM(seat_count),0) count FROM newsletter_event_interests WHERE campaign_id=$1 AND reservation_status IN ('confirmed','attended')",
            [current.event_id],
          )
        ).rows[0].count,
      );
      if (
        accepted + legacy >= current.total_capacity &&
        !req.body?.overrideCapacity
      )
        return res.status(409).json({
          error:
            "Event capacity is full. Confirm an authorised override to continue.",
        });
    }
    const result = await pool.query(
      `UPDATE event_applications SET status=$1,registration_status=CASE WHEN $1 IN ('accepted','attended') THEN 'approved' ELSE $1 END,attendance_status=CASE WHEN $1='attended' THEN 'attended' ELSE attendance_status END,attended_at=CASE WHEN $1='attended' THEN NOW() ELSE attended_at END,admin_note=$2,updated_at=NOW(),accepted_at=CASE WHEN $1='accepted' THEN NOW() ELSE accepted_at END,rejected_at=CASE WHEN $1='rejected' THEN NOW() ELSE rejected_at END,cancelled_at=CASE WHEN $1='cancelled' THEN NOW() ELSE cancelled_at END WHERE id=$3 RETURNING *`,
      [next, clean(req.body?.adminNote, 1000) || null, req.params.id],
    );
    const application = result.rows[0];
    if (
      application.status !== current.status &&
      ["accepted", "waitlisted", "rejected"].includes(next)
    )
      void sendEmail({
        to: application.email,
        subject: `Your event application is ${next}`,
        html: emailShell(
          `<h1>Application ${escapeHtml(next)}</h1><p>Your application <strong>${escapeHtml(application.application_number)}</strong> for ${escapeHtml(current.title_en)} is now ${escapeHtml(next)}.</p>`,
        ),
      }).catch(() => {});
    return res.json({ application });
  },
);
adminCheckoutRouter.put("/bank/:currency", async (req, res) => {
  const currency = req.params.currency === "USD" ? "USD" : "TRY";
  await ensureSchema();
  const b = req.body || {};
  const result = await pool.query(
    `UPDATE bank_transfer_settings SET enabled=$1,account_holder=$2,bank_name=$3,iban=$4,swift_bic=$5,branch_info=$6,bank_address=$7,instructions=$8,notification_email=$9,updated_at=NOW() WHERE currency=$10 RETURNING *`,
    [
      Boolean(b.enabled),
      clean(b.accountHolder, 160),
      clean(b.bankName, 160),
      clean(b.iban, 80),
      clean(b.swiftBic, 40) || null,
      clean(b.branchInfo, 200) || null,
      clean(b.bankAddress, 300) || null,
      clean(b.instructions, 1000) || null,
      clean(b.notificationEmail, 254) || null,
      currency,
    ],
  );
  res.json({ account: result.rows[0] });
});

export default publicRouter;
