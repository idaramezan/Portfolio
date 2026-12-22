import { validAvailabilityEdits, writeAvailabilityOverrides } from "../lib/fourthwall-overrides";
import {
  Router,
  type NextFunction,
  type Request,
  type Response,
} from "express";
import { pool } from "@workspace/db";
import { lockedProductIds } from "../lib/product-drops";
import { randomUUID } from "node:crypto";
import { deliverProductDrops } from "../lib/product-drop-delivery";
import { getFourthwallCatalog } from "./international";

const router = Router();
const ACEO_DIMENSION = "6.4 × 8.9 cm · 2.5 × 3.5 in";

async function ensureTable() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS shop_settings (
      id TEXT PRIMARY KEY,
      payload JSONB NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
}

function isShopSettingsAdmin(request: Request) {
  const password = request.headers["x-admin-password"];
  const expected =
    process.env.ADMIN_PASSWORD ||
    (process.env.NODE_ENV === "development" ? "a0019280718" : undefined);
  return Boolean(expected && password === expected);
}

function requireAdmin(request: Request, response: Response, next: NextFunction) {
  if (!isShopSettingsAdmin(request))
    return response
      .status(401)
      .json({ error: "Admin authentication required" });
  return next();
}

function isShopSettings(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const record = value as Record<string, unknown>;
  return (
    Array.isArray(record.printProducts) &&
    Array.isArray(record.originalProducts)
  );
}

function validPublicSocialUrls(settings: Record<string, unknown>) {
  const links = settings.siteLinks;
  if (!links || typeof links !== "object" || Array.isArray(links)) return true;
  return [
    "instagramUrl",
    "tiktokUrl",
    "twitchUrl",
    "kickUrl",
    "discordUrl",
    "youtubeUrl",
  ].every((key) => {
    const value = String((links as Record<string, unknown>)[key] || "").trim();
    if (!value) return true;
    try {
      return new URL(value).protocol === "https:";
    } catch {
      return false;
    }
  });
}

function validFourthwallConnections(settings: Record<string, unknown>) {
  const configured = process.env.FOURTHWALL_SHOP_URL;
  let expectedHost = "";
  try {
    expectedHost = configured ? new URL(configured).hostname : "";
  } catch {
    return false;
  }
  const products = [settings.printProducts, settings.originalProducts].flatMap(
    (value) => (Array.isArray(value) ? value : []),
  );
  return products.every((product) => {
    if (!product || typeof product !== "object") return false;
    const record = product as Record<string, unknown>;
    const id = String(record.fourthwallProductId || "").trim();
    const url = String(record.fourthwallProductUrl || "").trim();
    const type = String(record.fourthwallLinkType || "").trim();
    if (type && !["exact", "edition", "related"].includes(type)) return false;
    if (id && id.length > 200) return false;
    const grouped = Boolean(record.fourthwallVariantGroupEnabled);
    const variants = Array.isArray(record.fourthwallVariants)
      ? record.fourthwallVariants
      : [];
    if (grouped) {
      const enabled = variants.filter(
        (variant) =>
          variant &&
          typeof variant === "object" &&
          Boolean((variant as Record<string, unknown>).enabled),
      ) as Record<string, unknown>[];
      const ids = enabled.map((variant) =>
        String(variant.fourthwallProductId || "").trim(),
      );
      const types = enabled.map((variant) =>
        String(variant.variantType || "").trim(),
      );
      const sizes = enabled.map((variant) =>
        String(variant.sizeLabel || "").trim(),
      );
      if (
        !enabled.length ||
        ids.some((value) => !value || value.length > 200) ||
        types.some((value) => !value || value.length > 50) ||
        // Existing grouped mappings predate sizeLabel. Keep them loadable and
        // savable; ProductEditor requires labels when a product is published.
        sizes.some((value) => value.length > 100) ||
        new Set(ids).size !== ids.length ||
        [...new Set(types)].some(
          (format) =>
            enabled.filter(
              (variant) =>
                String(variant.variantType || "").trim() === format &&
                Boolean(variant.isDefault),
            ).length > 1,
        )
      )
        return false;
      for (const variant of enabled) {
        const variantUrl = String(variant.fourthwallProductUrl || "").trim();
        if (!variantUrl) continue;
        try {
          const parsed = new URL(variantUrl);
          if (
            parsed.protocol !== "https:" ||
            !expectedHost ||
            parsed.hostname !== expectedHost
          )
            return false;
        } catch {
          return false;
        }
      }
    }
    if (!url) return true;
    try {
      const parsed = new URL(url);
      return (
        parsed.protocol === "https:" &&
        Boolean(expectedHost) &&
        parsed.hostname === expectedHost
      );
    } catch {
      return false;
    }
  });
}
function validProductSales(settings: Record<string, any>) {
  const sales = [
    ...(settings.printProducts || []).map((item: any) => item.sale),
    ...(settings.originalProducts || []).map((item: any) => item.sale),
    ...(settings.readyMadePalettes || []).map((item: any) => item.sale),
    ...(settings.mailClubEditions || []).map((item: any) => item.sale),
    settings.paletteSettings?.sale,
  ].filter(Boolean);
  return sales.every(
    (sale: any) =>
      typeof sale.enabled === "boolean" &&
      Number.isFinite(Number(sale.percentage)) &&
      Number(sale.percentage) >= 1 &&
      Number(sale.percentage) <= 100 &&
      typeof sale.allowDiscountCodes === "boolean" &&
      (!sale.startsAt || Number.isFinite(Date.parse(sale.startsAt))) &&
      (!sale.endsAt || Number.isFinite(Date.parse(sale.endsAt))) &&
      (!sale.startsAt ||
        !sale.endsAt ||
        Date.parse(sale.startsAt) < Date.parse(sale.endsAt)),
  );
}

function normalizeAceos(settings: Record<string, any>) {
  const products = Array.isArray(settings.printProducts)
    ? settings.printProducts
    : [];
  for (const product of products) {
    if (product?.category !== "aceo") continue;
    const price = Number(product.priceMinor ?? product.priceUsdCents);
    const inventory = Number(product.inventory);
    if (!Number.isInteger(price) || price <= 0)
      return "ACEO price must be greater than zero.";
    if (!Number.isInteger(inventory) || inventory < 0 || inventory > 1)
      return "ACEO inventory must be zero or one.";
    Object.assign(product, {
      kind: "print",
      priceCurrency: "TRY",
      priceMinor: price,
      priceUsdCents: price,
      dimension: ACEO_DIMENSION,
      maxPerUser: 1,
      availableInTurkiye: true,
      availableInternationally: false,
      freeShippingInTurkiye: true,
      paintedLive: true,
      ...(inventory === 0 && product.status === "published"
        ? { status: "sold_out", available: false }
        : {}),
    });
    delete product.printOptions;
    delete product.tshirtOptions;
    delete product.mugOptions;
    delete product.stickerOptions;
    delete product.fourthwallProductId;
    delete product.fourthwallProductUrl;
    delete product.fourthwallLinkType;
  }
  return null;
}

router.get("/product-drops", async (_request, response) => {
  const result = await pool.query(
    `SELECT d.id, d.name, d.description, d.release_at, d.status,
      array_agg(p.product_id) AS product_ids
      FROM product_drops d JOIN product_drop_products p ON p.drop_id = d.id
      WHERE d.status = 'cancelled' OR (d.status = 'published' AND d.release_at > now())
      GROUP BY d.id`,
  );
  response.setHeader("Cache-Control", "no-store");
  const settings = await pool.query("SELECT payload FROM shop_settings WHERE id='primary'");
  const products = settings.rows[0]?.payload?.printProducts || [];
  return response.json({
    serverNow: Date.now(),
    drops: result.rows.map((drop) => ({
      ...drop,
      fourthwall_listings: products
        .filter((product: { id: string }) => drop.product_ids.includes(product.id))
        .flatMap((product: { id: string; fourthwallProductId?: string; fourthwallVariants?: Array<{ fourthwallProductId: string; variantType: string }> }) => [
          ...(product.fourthwallProductId ? [{ id: product.fourthwallProductId, listingId: product.id }] : []),
          ...(product.fourthwallVariants || []).map((variant) => ({ id: variant.fourthwallProductId, listingId: product.id, format: variant.variantType })),
        ]),
      fourthwall_ids: products
        .filter((product: { id: string }) => drop.product_ids.includes(product.id))
        .flatMap((product: { fourthwallProductId?: string; fourthwallVariants?: Array<{ fourthwallProductId: string }> }) =>
          [product.fourthwallProductId, ...(product.fourthwallVariants || []).map((variant) => variant.fourthwallProductId)].filter(Boolean)),
    })),
  });
});

router.get("/admin/product-drops", requireAdmin, async (_request, response) => {
  const result = await pool.query(
    `SELECT d.*, ARRAY(SELECT product_id FROM product_drop_products WHERE drop_id = d.id) AS product_ids
      FROM product_drops d ORDER BY release_at DESC`,
  );
  return response.json({ drops: result.rows });
});

router.get(["/admin/product-drops/interests", "/admin/product-drops/:id/interests"], requireAdmin, async (request, response) => {
  const result = await pool.query(
    `SELECT i.email, i.drop_id, r.product_id, r.product_title, r.image_url, coalesce(r.drop_name,d.name) AS drop_name,
       r.format,r.country,r.admin_status,r.new_subscriber,
       coalesce(r.subscribed_at,i.subscribed_at) AS subscribed_at,
       CASE WHEN i.delivery_status IN ('sending', 'failed') AND i.first_attempt_at <= now()-interval '20 hours'
         THEN 'needs review' ELSE i.delivery_status END AS delivery_status,
       CASE WHEN s.unsubscribed_at IS NOT NULL THEN 'Unsubscribed'
         WHEN s.id IS NOT NULL THEN 'Subscribed' ELSE 'Release only' END AS newsletter_status
       FROM product_drop_interests i LEFT JOIN newsletter_subscribers s ON s.email=i.email
       JOIN product_drops d ON d.id=i.drop_id
       LEFT JOIN product_drop_registrations r ON r.drop_id=i.drop_id AND r.email=i.email
       WHERE ($1::uuid IS NULL OR i.drop_id=$1) ORDER BY coalesce(r.subscribed_at,i.subscribed_at) DESC`,
    [request.params.id || null],
  );
  response.setHeader("Cache-Control", "no-store");
  return response.json({ interests: result.rows });
});

router.put("/admin/product-drops/:id/send", requireAdmin, async (request, response) => {
  if (!process.env.RESEND_API_KEY)
    return response.status(503).json({ error: "Email provider is not configured." });
  const due = await pool.query(
    "SELECT id FROM product_drops WHERE id=$1 AND status='published' AND release_at <= now()",
    [request.params.id],
  );
  if (!due.rowCount) return response.status(409).json({ error: "The drop has not been released." });
  return response.json({ sent: await deliverProductDrops(request.params.id) });
});

router.put("/admin/product-drops", requireAdmin, async (request, response) => {
  const { id, name, description, releaseAt, status, productIds } = request.body ?? {};
  if (
    (id && !/^[a-f0-9-]{36}$/i.test(id)) ||
    typeof name !== "string" || !name.trim() || name.length > 160 ||
    !Number.isFinite(Date.parse(releaseAt)) ||
    !["draft", "published", "cancelled"].includes(status) ||
    !Array.isArray(productIds) || !productIds.length ||
    !productIds.every((productId) => typeof productId === "string")
  ) return response.status(400).json({ error: "Enter a name, release time and valid products." });
  const client = await pool.connect();
  const dropId = id || randomUUID();
  try {
    await client.query("BEGIN");
    const result = await client.query("SELECT payload FROM shop_settings WHERE id='primary' FOR UPDATE");
    const eligible = new Set((result.rows[0]?.payload?.printProducts || [])
      .filter((product: { status: string; fourthwallProductId?: string; fourthwallVariantGroupEnabled?: boolean }) =>
        product.status === "published" && (product.fourthwallProductId || product.fourthwallVariantGroupEnabled))
      .map((product: { id: string }) => product.id));
    if (!productIds.every((productId) => eligible.has(productId))) {
      await client.query("ROLLBACK");
      return response.status(400).json({ error: "Select published Fourthwall listings." });
    }
    await client.query(
      `INSERT INTO product_drops (id, name, description, release_at, status)
        VALUES ($1,$2,$3,$4,$5) ON CONFLICT (id) DO UPDATE SET
        name=excluded.name, description=excluded.description, release_at=excluded.release_at,
        status=excluded.status, updated_at=now()`,
      [dropId, name.trim(), String(description || "").slice(0, 2000), new Date(releaseAt).toISOString(), status],
    );
    await client.query("DELETE FROM product_drop_products WHERE drop_id=$1", [dropId]);
    await client.query(
      "INSERT INTO product_drop_products (drop_id, product_id) SELECT $1, unnest($2::text[])",
      [dropId, [...new Set(productIds)]],
    );
    await client.query("COMMIT");
    return response.json({ id: dropId });
  } catch (error) {
    await client.query("ROLLBACK");
    if ((error as { code?: string }).code === "23505")
      return response.status(409).json({ error: "A selected product already belongs to a drop." });
    throw error;
  } finally {
    client.release();
  }
});

router.get("/shop-settings", async (request, response) => {
  try {
    await ensureTable();
    const result = await pool.query(
      "SELECT payload, updated_at FROM shop_settings WHERE id = $1 LIMIT 1",
      ["primary"],
    );
    if (!result.rows[0]) return response.status(204).end();
    const settings = result.rows[0].payload;
    let upgraded = false;
    if (!settings.paletteSettings) {
      settings.paletteSettings = {
        enabled: true,
        priceMinor: 120000,
        coverImage: "/assets/custom-watercolor-palette.jpg",
        types: [],
        colors: [],
      };
      upgraded = true;
    }
    if (!Array.isArray(settings.paletteSettings.types)) {
      settings.paletteSettings.types = [
        {
          id: "resin",
          enabled: true,
          nameEn: "Resin",
          nameTr: "Reçine",
          descriptionEn: "Smooth, translucent and full of flowing colour.",
          descriptionTr: "Pürüzsüz, yarı saydam ve akışkan renklerle dolu.",
        },
        {
          id: "stone",
          enabled: true,
          nameEn: "Stone",
          nameTr: "Taş",
          descriptionEn: "Textured, weighty and naturally one of a kind.",
          descriptionTr: "Dokulu, ağırlıklı ve doğal olarak benzersiz.",
        },
      ];
      upgraded = true;
    }
    if (!Array.isArray(settings.paletteSettings.colors)) {
      const defaults = [
        ["dusty-rose", "Dusty Rose", "Pudra Gülü", "#c98f91"],
        ["sky-blue", "Sky Blue", "Gök Mavisi", "#78bddd"],
        ["sage", "Sage", "Adaçayı", "#9ca98c"],
        ["lavender", "Lavender", "Lavanta", "#a99abd"],
      ];
      settings.paletteSettings.colors = defaults.flatMap(
        ([id, nameEn, nameTr, hex], displayOrder) =>
          ["resin", "stone"].map((paletteType) => ({
            id: `${paletteType}-${id}`,
            paletteType,
            nameEn,
            nameTr,
            hex,
            enabled: true,
            displayOrder,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          })),
      );
      upgraded = true;
    }
    if (!Array.isArray(settings.readyMadePalettes)) {
      settings.readyMadePalettes = [];
      upgraded = true;
    } else {
      settings.readyMadePalettes = settings.readyMadePalettes.map(
        (palette: any) => {
          if (palette.colors) return palette;
          upgraded = true;
          return { ...palette, colors: palette.description || "" };
        },
      );
    }
    if (typeof settings.mailClubEnabled !== "boolean") {
      settings.mailClubEnabled = true;
      upgraded = true;
    }
    if (!Array.isArray(settings.mailClubEditions)) {
      settings.mailClubEditions = [
        {
          id: "mail-club-october",
          slug: "october-mail-club",
          internalName: "October Mail Club",
          title: "October Mail Club",
          titleTr: "Ekim Mail Club",
          monthYear: "2026-10",
          description:
            "A small collection of things I made for this month, sent only to the people who choose to keep a piece of it.",
          descriptionTr:
            "Bu ay için hazırladığım küçük bir koleksiyon, ondan bir parça saklamayı seçen insanlara gönderiliyor.",
          coverImage: "/assets/mail-club-october.jpg",
          altText: "October Mail Club contents",
          priceMinor: 49000,
          stock: 20,
          enabled: true,
          status: "published",
          current: true,
          createdAt: new Date().toISOString(),
          publishedAt: new Date().toISOString(),
        },
      ];
      upgraded = true;
    }
    if (!Array.isArray(settings.animationMerchProductIds)) {
      settings.animationMerchProductIds = [];
      upgraded = true;
    }
    settings.printProducts = (settings.printProducts || []).map(
      (product: Record<string, unknown>, index: number) => {
        const next = { ...product };
        if (!next.createdAt) {
          next.createdAt = new Date(
            Date.UTC(2020, 0, 1, 0, 0, index + 1),
          ).toISOString();
          upgraded = true;
        }
        return next;
      },
    );
    const beforeAceoUpgrade = JSON.stringify(settings.printProducts);
    normalizeAceos(settings);
    if (JSON.stringify(settings.printProducts) !== beforeAceoUpgrade)
      upgraded = true;
    if (upgraded)
      await pool.query(
        "UPDATE shop_settings SET payload=$1::jsonb,updated_at=NOW() WHERE id='primary'",
        [JSON.stringify(settings)],
      );
    if (settings.printProducts.some((product: Record<string, unknown>) => product.useFourthwallPresentation === true)) {
      const catalog = await getFourthwallCatalog().catch(() => null);
      const products = structuredClone(catalog?.products || []);
      await (await import("../lib/fourthwall-images")).resolveFourthwallImages(products).catch(() => {
        request.log.warn("Could not resolve stored gallery images");
      });
      const linked = new Map(products.map((product) => [product.id, product]));
      settings.printProducts = settings.printProducts.map((product: Record<string, unknown>) => {
        if (product.useFourthwallPresentation !== true) return product;
        const source = linked.get(String(product.fourthwallProductId));
        if (!source) return product;
        const gallery = source.images
          .map((image) => image.url)
          .filter((url) => url !== source.primaryImage?.url);
        return {
          ...product,
          name: source.name,
          description: source.description || "",
          fullDescription: source.description || "",
          imageUrl: source.primaryImage?.url || product.imageUrl,
          altText: source.primaryImage?.alt || source.name,
          galleryImagesTurkiye: source.images.length ? gallery : product.galleryImagesTurkiye,
          galleryImagesInternational: source.images.length ? gallery : product.galleryImagesInternational,
        };
      });
    }
    const artworkKeys = ["imageUrl", "coverImage", "framedImageUrl", "unframedImageUrl", "galleryImages", "galleryImagesTurkiye", "galleryImagesInternational"];
    const imageUrls = (product: Record<string, any>) => [
      ...artworkKeys.flatMap((key) => Array.isArray(product[key]) ? product[key] : [product[key]]),
      ...(Array.isArray(product.tshirtOptions?.colors) ? product.tshirtOptions.colors : []).map((color: { imageUrl?: string }) => color.imageUrl),
    ].filter((url): url is string => typeof url === "string" && url.startsWith("https://imgproxy.fourthwall.dev/"));
    const stored = await (await import("../lib/fourthwall-images")).storedFourthwallImages(
      [...new Set<string>([...settings.printProducts, ...settings.originalProducts.filter((original: any) => settings.printProducts.some((print: any) => print.originalArtworkId === original.id))].flatMap(imageUrls))],
    ).catch(() => new Map<string, string>());
    const resolveStoredImages = (product: Record<string, any>) => {
      const next = { ...product };
      const resolve = (url: string) => stored.get(url) ?? url;
      for (const key of artworkKeys) {
        if (typeof next[key] === "string") next[key] = resolve(next[key]);
        else if (Array.isArray(next[key])) next[key] = next[key].map(resolve);
      }
      if (Array.isArray(next.tshirtOptions?.colors))
        next.tshirtOptions = { ...next.tshirtOptions, colors: next.tshirtOptions.colors.map((color: { imageUrl?: string }) =>
          color.imageUrl ? { ...color, imageUrl: resolve(color.imageUrl) } : color) };
      return next;
    };
    if (stored.size) {
      settings.printProducts = settings.printProducts.map(resolveStoredImages);
      const linkedIds = new Set(settings.printProducts.map((print: any) => print.originalArtworkId));
      settings.originalProducts = settings.originalProducts.map((original: any) =>
        linkedIds.has(original.id) ? resolveStoredImages(original) : original);
    }
    const admin = isShopSettingsAdmin(request);
    if (!admin) {
      const locked = await lockedProductIds();
      settings.originalProducts = settings.originalProducts.flatMap((original: any) => {
        const print = settings.printProducts.find((entry: any) => entry.originalArtworkId === original.id);
        if (!print) return [original];
        if (!print.offerOriginalArtwork) return [];
        if (!locked.has(String(print.id))) return [original];
        const { id, slug, kind, name, imageUrl, altText, galleryImages, galleryImagesTurkiye, galleryImagesInternational, status } = original;
        return [{ id, slug, kind, name, imageUrl, altText, galleryImages, galleryImagesTurkiye,
          galleryImagesInternational, status, available: false, releasePreview: true }];
      });

      settings.printProducts = settings.printProducts.map((product: Record<string, unknown>) => {
        if (!locked.has(String(product.id))) return product;
        const {
          id, slug, kind, category, name, imageUrl, altText, galleryImages,
          galleryImagesTurkiye, galleryImagesInternational, status, available,
          availableInTurkiye, availableInternationally, displayOrder, featured,
          fourthwallProductId, fourthwallVariantGroupEnabled, createdAt, originalArtworkId, offerOriginalArtwork, showOriginalArtwork,
        } = product;
        return {
          id, slug, kind, category, name, imageUrl, altText, galleryImages,
          galleryImagesTurkiye, galleryImagesInternational, status, available,
          availableInTurkiye, availableInternationally, displayOrder, featured,
          fourthwallProductId, fourthwallVariantGroupEnabled, createdAt, originalArtworkId, offerOriginalArtwork, showOriginalArtwork, releasePreview: true,
        };
      });
    }
    response.setHeader("Cache-Control", "no-store");
    return response.json({
      settings,
      updatedAt: result.rows[0].updated_at,
    });
  } catch (error) {
    request.log.error({ error }, "Failed to load shop settings");
    return response
      .status(500)
      .json({ error: "Shop settings could not be loaded" });
  }
});

router.put("/admin/fourthwall-availability", requireAdmin, async (request, response) => {
  const edits = request.body?.availability;
  if (!validAvailabilityEdits(edits)) return response.status(400).json({ error: "Invalid availability changes." });
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await writeAvailabilityOverrides(client, edits);
    await client.query("COMMIT");
    return response.json({ ok: true });
  } catch (error) {
    await client.query("ROLLBACK");
    request.log.error({ error }, "Could not save Fourthwall availability");
    return response.status(500).json({ error: "Could not save Fourthwall availability." });
  } finally {
    client.release();
  }
});

router.put("/admin/product-relations", requireAdmin, async (request, response) => {
  const changes = request.body?.changes;
  const availability = request.body?.availability ?? [];
  if (!validAvailabilityEdits(availability) || !Array.isArray(changes) || (!changes.length && !availability.length) || changes.length > 200 ||
    changes.some((change) => !change || typeof change.id !== "string" ||
      !(change.target === null || typeof change.target === "string") ||
      !(change.previous === null || typeof change.previous === "string")) ||
    new Set(changes.map((change) => change.id)).size !== changes.length)
    return response.status(400).json({ error: "Invalid relationship changes." });
  const catalogue = changes.length ? await getFourthwallCatalog().catch(() => null) : null;
  if (changes.length && (!catalogue || catalogue.expiresAt <= Date.now()))
    return response.status(503).json({ error: "Fourthwall catalog unavailable." });
  const byId = new Map((catalogue?.products ?? []).map((product) => [product.id, product]));
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await client.query("SELECT payload FROM shop_settings WHERE id='primary' FOR UPDATE");
    const settings = result.rows[0]?.payload;
    if (!Array.isArray(settings?.printProducts)) throw new Error("Shop catalog unavailable.");
    const types = settings.fourthwallClassifications || {};
    const changesById = new Map(changes.map((change) => [change.id, change]));
    const occupied = new Set<string>();
    for (const listing of settings.printProducts) {
      if (listing.fourthwallProductId) occupied.add(listing.fourthwallProductId);
      for (const variant of listing.fourthwallVariants || []) {
        if (variant.id === "related-format" && changesById.has(listing.id)) continue;
        occupied.add(variant.fourthwallProductId);
      }
    }
    for (const { id, target, previous } of changes) {
      const listing = settings.printProducts.find((entry: { id: string }) => entry.id === id);
      const primary = byId.get(listing?.fourthwallProductId);
      if (!listing || listing.status !== "published" || (listing.category || "print") !== "print" || !primary)
        throw new Error("A selected primary listing is no longer available.");
      const variants = listing.fourthwallVariants || [];
      const related = variants.find((variant: { id: string }) => variant.id === "related-format");
      if ((related?.fourthwallProductId || null) !== previous)
        throw new Error("A relationship changed in another session. Reload before saving.");
      const primaryMapping = variants.find((variant: { enabled: boolean; fourthwallProductId: string }) =>
        variant.enabled && variant.fourthwallProductId === primary.id);
      const classified = types[primary.id];
      const primaryFormat = primaryMapping?.variantType || (classified === "Poster" ? "poster" : classified === "Framed" ? "framed" : null);
      const remaining = variants.filter((variant: { id: string }) => variant.id !== "related-format");
      if (target) {
        if (primaryFormat !== "poster" && primaryFormat !== "framed")
          throw new Error("Classify the primary product as Poster or Framed first.");
        const opposite = primaryFormat === "poster" ? "framed" : "poster";
        const relatedProduct = byId.get(target);
        if (!relatedProduct || occupied.has(target) || types[target] !== (opposite === "framed" ? "Framed" : "Poster"))
          throw new Error("A related product is already used or has an incompatible format.");
        if (remaining.some((variant: { enabled: boolean; variantType: string }) => variant.enabled && variant.variantType === opposite))
          throw new Error("This format already has advanced mappings. Edit it in the product editor.");
        if (!primaryMapping && remaining.some((variant: { id: string }) => variant.id === "primary-format"))
          throw new Error("The primary format is disabled. Enable it in the product editor first.");
        if (!primaryMapping) remaining.push({
          id: "primary-format", fourthwallProductId: primary.id, fourthwallProductUrl: primary.externalUrl,
          variantType: primaryFormat, label: primaryFormat === "poster" ? "Poster" : "Framed",
          enabled: true, isDefault: !remaining.some((variant: { enabled: boolean; variantType: string; isDefault: boolean }) =>
            variant.enabled && variant.variantType === primaryFormat && variant.isDefault), sortOrder: 0,
        });
        remaining.push({
          id: "related-format", fourthwallProductId: target, fourthwallProductUrl: relatedProduct.externalUrl,
          variantType: opposite, label: opposite === "framed" ? "Framed" : "Poster",
          enabled: true, isDefault: true, sortOrder: 1,
        });
        occupied.add(target);
        listing.fourthwallDefaultFormat ||= primaryFormat;
        if (listing.printOptions?.framing && listing.printOptions.framing.frameAdditionalPriceUsdCents == null &&
          listing.printOptions.framing.framePriceDifferenceUsdCents == null)
          listing.printOptions.framing.frameAdditionalPriceUsdCents = 30_000;
      }
      listing.fourthwallVariants = remaining;
      listing.fourthwallVariantGroupEnabled = remaining.some((variant: { enabled: boolean }) => variant.enabled);
    }
    await writeAvailabilityOverrides(client, availability);
    if (changes.length && !validFourthwallConnections(settings)) throw new Error("Invalid Fourthwall format mappings.");
    if (changes.length) await client.query("UPDATE shop_settings SET payload=$1::jsonb, updated_at=now() WHERE id='primary'", [JSON.stringify(settings)]);
    await client.query("COMMIT");
    return response.json({ ok: true });
  } catch (error) {
    await client.query("ROLLBACK");
    if (error && typeof error === "object" && "code" in error) {
      request.log.error({ error }, "Failed to save product relations");
      return response.status(500).json({ error: "Could not save relationships." });
    }
    return response.status(409).json({ error: error instanceof Error ? error.message : "Could not save relationships." });
  } finally {
    client.release();
  }
});

router.put("/admin/shop-settings", requireAdmin, async (request, response) => {
  if (!isShopSettings(request.body?.settings))
    return response
      .status(400)
      .json({ error: "Valid shop settings are required" });
  const { printProducts, originalProducts } = request.body.settings;
  const originalIds = new Set(originalProducts.map((original: any) => original.id));
  const associations = new Set<string>();
  for (const print of printProducts) {
    if (!print.originalArtworkId && !print.offerOriginalArtwork) continue;
    if (!originalIds.has(print.originalArtworkId) || associations.has(print.originalArtworkId) ||
        (print.offerOriginalArtwork && (print.category !== "print" || !print.fourthwallProductId))) {
      return response.status(400).json({ error: "Each linked print must refer to one unique Original artwork record." });
    }
    associations.add(print.originalArtworkId);
  }
  if (!validPublicSocialUrls(request.body.settings))
    return response
      .status(400)
      .json({ error: "Social links must be valid HTTPS URLs" });
  if (!validProductSales(request.body.settings))
    return response
      .status(400)
      .json({ error: "Product sale settings are invalid." });
  const currentMailEditions = Array.isArray(
    request.body.settings.mailClubEditions,
  )
    ? request.body.settings.mailClubEditions.filter(
        (edition: any) => edition?.current,
      )
    : [];
  if (currentMailEditions.length > 1)
    return response
      .status(400)
      .json({ error: "Only one Mail Club edition can be current." });
  const aceoError = normalizeAceos(request.body.settings);
  if (aceoError) return response.status(400).json({ error: aceoError });
  if (!validFourthwallConnections(request.body.settings))
    return response.status(400).json({
      error:
        "Fourthwall connections must use valid products and the configured Fourthwall shop",
    });
  try {
    await ensureTable();
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const result = await client.query(
        `INSERT INTO shop_settings (id, payload, updated_at)
         VALUES ($1, $2::jsonb, NOW())
         ON CONFLICT (id) DO UPDATE
         SET payload = EXCLUDED.payload, updated_at = NOW()
         RETURNING updated_at`,
        ["primary", JSON.stringify(request.body.settings)],
      );
      await client.query("COMMIT");
      return response.json({
        ok: true,
        updatedAt: result.rows[0].updated_at,
        deletedImages: 0,
      });
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  } catch (error) {
    request.log.error({ error }, "Failed to save shop settings");
    return response
      .status(500)
      .json({ error: "Shop settings could not be saved" });
  }
});

export default router;
