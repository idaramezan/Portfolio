import { fourthwallAvailability } from "../lib/fourthwall-availability";
import { Router } from "express";

const router = Router();
const API_ORIGIN = "https://storefront-api.fourthwall.com";

type InternationalProduct = {
  id: string;
  slug: string;
  name: string;
  description?: string;
  primaryImage?: { url: string; width?: number; height?: number; alt: string };
  images: { url: string; width?: number; height?: number; alt: string }[];
  price: { amount: number; currency: string; formatted: string };
  compareAtPrice?: { amount: number; currency: string; formatted: string };
  available: boolean;
  soldOut: boolean;
  updatedAt?: string;
  variants: {
    id: string;
    name: string;
    rawName: string;
    images?: InternationalProduct["images"];
    attributes?: {
      description?: string;
      color?: { name: string; swatch?: string };
      size?: { name: string };
    };
    available: boolean;
    availabilityKnown?: boolean;
    price: { amount: number; currency: string; formatted: string };
  }[];
  externalUrl: string;
};
type Cache = {
  products: InternationalProduct[];
  fetchedAt: string;
  expiresAt: number;
  collection: string;
  lastError: string | null;
};
let cache: Cache | null = null;
let lastAttempt: string | null = null;

function decodeHtmlText(value: unknown) {
  const named: Record<string, string> = {
    amp: "&",
    apos: "'",
    gt: ">",
    lt: "<",
    nbsp: " ",
    quot: '"',
  };
  return String(value || "").replace(
    /&(#(?:x[0-9a-f]+|\d+)|[a-z]+);/gi,
    (match, entity: string) => {
      if (entity[0] === "#") {
        const hexadecimal = entity[1]?.toLowerCase() === "x";
        const point = Number.parseInt(
          entity.slice(hexadecimal ? 2 : 1),
          hexadecimal ? 16 : 10,
        );
        return Number.isFinite(point) ? String.fromCodePoint(point) : match;
      }
      return named[entity.toLowerCase()] ?? match;
    },
  );
}

function configuredShopUrl() {
  const raw = process.env.FOURTHWALL_SHOP_URL;
  if (!raw) return null;
  try {
    const url = new URL(raw);
    return url.protocol === "https:" ? url : null;
  } catch {
    return null;
  }
}
function productUrl(slug: string) {
  const shop = configuredShopUrl();
  if (!shop) return null;
  const url = new URL(`/products/${encodeURIComponent(slug)}`, shop);
  return url.hostname === shop.hostname ? url.toString() : null;
}
function money(amount: number, currency: string) {
  try {
    return new Intl.NumberFormat("en", { style: "currency", currency }).format(
      amount,
    );
  } catch {
    return `${amount.toFixed(2)} ${currency}`;
  }
}
function mapImages(input: unknown, name: string): InternationalProduct["images"] {
  return (Array.isArray(input) ? input : [])
        .filter(
          (image: any) =>
            typeof image?.url === "string" && image.url.startsWith("https://"),
        )
        .map((image: any) => ({
          url: image.url,
          width: Number(image.width) || undefined,
          height: Number(image.height) || undefined,
          alt: decodeHtmlText(image.altText || `${name} product image`),
        }));
}

function mapProducts(payload: unknown): InternationalProduct[] {
  if (!payload || typeof payload !== "object")
    throw new Error("Malformed provider response");
  const rows = Array.isArray((payload as any).results)
    ? (payload as any).results
    : Array.isArray(payload)
      ? payload
      : null;
  if (!rows) throw new Error("Malformed provider response");
  return rows
    .flatMap((raw: any) => {
      if (
        !raw ||
        typeof raw.id !== "string" ||
        typeof raw.slug !== "string" ||
        typeof raw.name !== "string"
      )
        return [];
      const externalUrl = productUrl(raw.slug);
      if (!externalUrl) return [];
      const variants: InternationalProduct["variants"] = (
        Array.isArray(raw.variants) ? raw.variants : []
      ).flatMap((variant: any) => {
        const amount = Number(variant?.unitPrice?.value);
        const currency = String(variant?.unitPrice?.currency || "USD");
        if (!Number.isFinite(amount)) return [];
        const colorName = decodeHtmlText(
          variant?.attributes?.color?.name,
        ).trim();
        const sizeName = decodeHtmlText(variant?.attributes?.size?.name).trim();
        const description = decodeHtmlText(
          variant?.attributes?.description,
        ).trim();
        const availability = fourthwallAvailability(variant.stock, variant.state?.type, raw.state?.type);
        const rawName = String(variant.name || "Standard");
        return [
          {
            id: String(variant.id || variant.name || "variant"),
            name: decodeHtmlText(rawName),
            rawName,
            images: mapImages(variant.images, raw.name),
            attributes:
              colorName || sizeName || description
                ? {
                    ...(description ? { description } : {}),
                    ...(colorName
                      ? {
                          color: {
                            name: colorName,
                            ...(typeof variant?.attributes?.color?.swatch ===
                            "string"
                              ? { swatch: variant.attributes.color.swatch }
                              : {}),
                          },
                        }
                      : {}),
                    ...(sizeName ? { size: { name: sizeName } } : {}),
                  }
                : undefined,
            availabilityKnown: availability !== undefined,
            available: availability === true,
            price: { amount, currency, formatted: money(amount, currency) },
          },
        ];
      });
      if (!variants.length) return [];
      const lowest = variants.reduce((a, b) =>
        a.price.amount <= b.price.amount ? a : b,
      );
      const images = mapImages(raw.images, raw.name);
      const available = variants.some((x) => x.available);
      const updatedAt = [raw.updatedAt, raw.publishedAt, raw.createdAt].find(
        (value) =>
          typeof value === "string" && Number.isFinite(Date.parse(value)),
      );
      return [
        {
          id: raw.id,
          slug: raw.slug,
          name: decodeHtmlText(raw.name),
          description:
            typeof raw.description === "string"
              ? decodeHtmlText(raw.description.replace(/<[^>]*>/g, " ")).trim()
              : undefined,
          primaryImage: images[0],
          images,
          price: lowest.price,
          available,
          soldOut: !available && variants.every((variant) => variant.availabilityKnown),
          variants,
          externalUrl,
          updatedAt,
        },
      ];
    })
    .sort(
      (a: InternationalProduct, b: InternationalProduct) =>
        (Date.parse(b.updatedAt || "") || 0) -
        (Date.parse(a.updatedAt || "") || 0),
    );
}
async function persistCatalog(data: Cache) {
  const { pool } = await import("@workspace/db");
  await pool.query(`CREATE TABLE IF NOT EXISTS fourthwall_inventory_cache (
    collection TEXT PRIMARY KEY, payload JSONB NOT NULL
  )`);
  await pool.query(`INSERT INTO fourthwall_inventory_cache(collection,payload) VALUES ($1,$2)
    ON CONFLICT (collection) DO UPDATE SET payload=EXCLUDED.payload
    WHERE fourthwall_inventory_cache.payload->>'fetchedAt' <= EXCLUDED.payload->>'fetchedAt'`,
    [data.collection, JSON.stringify(data)]);
}

async function restoreCatalog(): Promise<Cache | null> {
  if (!process.env.DATABASE_URL) return null;
  try {
    const { pool } = await import("@workspace/db");
    const result = await pool.query("SELECT payload FROM fourthwall_inventory_cache WHERE collection=$1",
      [process.env.FOURTHWALL_COLLECTION_HANDLE || "all"]);
    const saved = result.rows[0]?.payload as Cache | undefined;
    return saved ? { ...saved, expiresAt: 0, lastError: "Refresh failed" } : null;
  } catch { return null; }
}

async function refresh(strict = false) {
  lastAttempt = new Date().toISOString();
  const token = process.env.FOURTHWALL_STOREFRONT_TOKEN;
  if (!token || process.env.FOURTHWALL_INTEGRATION_ENABLED === "false")
    throw new Error("Integration is not configured");
  const collection = process.env.FOURTHWALL_COLLECTION_HANDLE || "all";
  const baseUrl = new URL(
    `/v1/collections/${encodeURIComponent(collection)}/products`,
    API_ORIGIN,
  );
  baseUrl.searchParams.set("storefront_token", token);
  baseUrl.searchParams.set("size", "50");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const rows: unknown[] = [];
    for (let page = 0; page < 100; page += 1) {
      const url = new URL(baseUrl);
      url.searchParams.set("page", String(page));
      const response = await fetch(url, {
        signal: controller.signal,
        headers: { Accept: "application/json" },
      });
      if (!response.ok) throw new Error(`Provider returned ${response.status}`);
      const payload = (await response.json()) as any;
      if (!payload || !Array.isArray(payload.results))
        throw new Error("Malformed provider response");
      rows.push(...payload.results);
      if (payload.paging?.hasNextPage !== true) break;
      if (page === 99)
        throw new Error("Provider pagination exceeded its safety limit");
    }
    const uniqueRows = [
      ...new Map(rows.map((row: any) => [row?.id || row?.slug, row])).values(),
    ];
    const products = mapProducts({ results: uniqueRows });
    const seconds = Math.max(
      60,
      Number(process.env.FOURTHWALL_CACHE_SECONDS || 600),
    );
    cache = {
      products,
      fetchedAt: new Date().toISOString(),
      expiresAt: Date.now() + seconds * 1000,
      collection,
      lastError: null,
    };
    if (process.env.DATABASE_URL) await persistCatalog(cache).catch(() => console.warn("Could not persist Fourthwall inventory."));
    return cache;
  } catch (error) {
    if (cache && !strict) {
      cache.lastError = "Refresh failed";
      return cache;
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

let inFlight: Promise<Cache> | undefined;
let retryAfter = 0;
export async function getFourthwallCatalog(requireFresh = false) {
  const now = Date.now();
  if (cache && !cache.lastError && (requireFresh ? now - Date.parse(cache.fetchedAt) < 15_000 : cache.expiresAt > now)) return cache;
  if (retryAfter > now) {
    if (cache && !requireFresh) return cache;
    throw new Error("Fourthwall availability could not be confirmed");
  }
  inFlight ??= refresh(true).catch((error) => {
    retryAfter = Date.now() + 15_000;
    if (cache) cache.lastError = "Refresh failed";
    throw error;
  }).finally(() => { inFlight = undefined; });
  try { return await inFlight; }
  catch (error) {
    if (!requireFresh) {
      cache ??= await restoreCatalog();
      if (cache) return cache;
    }
    throw error;
  }
}

router.get("/international", async (req, res) => {
  const enabled = process.env.FOURTHWALL_INTEGRATION_ENABLED !== "false";
  try {
    const data = await getFourthwallCatalog();
    let products = structuredClone(data.products);
    if (process.env.DATABASE_URL) {
      try { await (await import("../lib/fourthwall-images")).resolveFourthwallImages(products); }
      catch { req.log.warn("Could not read stored Fourthwall images"); }
    }
    const expected = process.env.ADMIN_PASSWORD || (process.env.NODE_ENV === "development" ? "a0019280718" : undefined);
    const admin = expected && req.headers["x-admin-password"] === expected;
    if (process.env.DATABASE_URL) products = await (await import("../lib/fourthwall-overrides")).effectiveFourthwallInventory(products, Boolean(admin));
    const locked = admin ? new Set<string>() : await (await import("../lib/product-drops")).lockedFourthwallProductIds();
    res.setHeader("Cache-Control", "no-store");
    return res.json({
      enabled,
      products: products.map((product) => {
        if (!locked.has(product.id)) return product;
        const { id, slug, name, primaryImage, images, updatedAt } = product;
        return { id, slug, name, primaryImage, images, updatedAt, releasePreview: true,
          available: false, soldOut: false, variants: [], externalUrl: "" };
      }),
      fetchedAt: data.fetchedAt,
      collection: data.collection,
      shopUrl: configuredShopUrl()?.toString() || null,
      stale: Boolean(data.lastError) || data.expiresAt <= Date.now(),
    });
  } catch {
    return res.status(503).json({
      enabled,
      products: [],
      shopUrl: configuredShopUrl()?.toString() || null,
      message: "The international collection is temporarily unavailable here.",
    });
  }
});
router.get("/admin/international/status", (_req, res) =>
  res.json({
    enabled: process.env.FOURTHWALL_INTEGRATION_ENABLED !== "false",
    tokenConfigured: Boolean(process.env.FOURTHWALL_STOREFRONT_TOKEN),
    shopUrl: configuredShopUrl()?.toString() || null,
    collection: process.env.FOURTHWALL_COLLECTION_HANDLE || "all",
    productCount: cache?.products.length || 0,
    lastSuccessfulSync: cache?.fetchedAt || null,
    lastRefreshAttempt: lastAttempt,
    cacheStatus: cache
      ? cache.expiresAt > Date.now()
        ? "fresh"
        : "stale"
      : "empty",
    lastError: cache?.lastError || null,
  }),
);
type ImageSync = {
  phase: "catalog" | "images" | "done" | "error";
  images?: Awaited<ReturnType<typeof import("../lib/fourthwall-images").syncFourthwallImages>>;
  error?: string;
};
let imageSync: ImageSync = { phase: "done" };
let lastImageSync: string | null = null;
router.get("/admin/international/image-sync", (_req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.json({ ...imageSync, lastImageSync });
});
router.post("/admin/international/refresh", (req, res) => {
  const expected = process.env.ADMIN_PASSWORD || (process.env.NODE_ENV === "development" ? "a0019280718" : undefined);
  if (!expected || req.headers["x-admin-password"] !== expected)
    return res.status(401).json({ error: "Admin authentication required" });
  if (imageSync.phase === "catalog" || imageSync.phase === "images")
    return res.status(202).json(imageSync);
  imageSync = { phase: "catalog" };
  void (async () => {
    try {
      const data = await refresh(true);
      imageSync = { phase: "images" };
      const images = await (await import("../lib/fourthwall-images")).syncFourthwallImages(data.products);
      if (!images.failed) lastImageSync = new Date().toISOString();
      imageSync = { phase: "done", images };
    } catch (error) {
      req.log.error({ error }, "Fourthwall synchronization failed");
      imageSync = { phase: "error", error: "Fourthwall catalog or persistent image storage could not be synchronized." };
    }
  })();
  return res.status(202).json(imageSync);
});
router.delete("/admin/international/cache", (_req, res) => {
  cache = null;
  return res.status(204).send();
});
export default router;
