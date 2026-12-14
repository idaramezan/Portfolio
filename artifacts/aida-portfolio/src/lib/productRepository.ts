import {
  loadShopSettings,
  saveShopSettings,
  type ManagedProduct,
  type ShopSettings,
  type StudioMailPackage,
} from "@/lib/store";
import {
  normalizeOriginalStatus,
  normalizeProductStatus,
} from "@/lib/product-status";
import { normalizeArtworkSurface } from "@/lib/artwork-surface";
import { ACEO_DIMENSION, isAceoProduct } from "@/lib/turkiye-products";
export type CatalogKind = "originals" | "prints" | "studio-mail";
const canonicalize = <T extends ManagedProduct | StudioMailPackage>(
  product: T,
  kind?: CatalogKind,
): T => {
  const isOriginal =
    kind === "originals" || ("kind" in product && product.kind === "original");
  const status = isOriginal
    ? normalizeOriginalStatus(
        product.status,
        "available" in product && product.available,
      )
    : normalizeProductStatus(
        product.status,
        "available" in product ? product.available : product.inventory > 0,
      );
  const normalized = {
    ...product,
    ...(isOriginal
      ? {
          priceCurrency: product.priceCurrency === "TRY" ? "TRY" : "USD",
          priceMinor: product.priceMinor ?? product.priceUsdCents,
          artworkSurface: normalizeArtworkSurface(
            (product as ManagedProduct).artworkSurface,
          ),
        }
      : {
          priceCurrency: "TRY",
          priceMinor: product.priceMinor ?? product.priceUsdCents,
        }),
    status,
    ...("available" in product
      ? {
          available: isOriginal
            ? status === "available"
            : status === "published",
        }
      : {}),
  } as T;
  if ("category" in normalized && isAceoProduct(normalized as ManagedProduct)) {
    return {
      ...normalized,
      dimension: ACEO_DIMENSION,
      inventory: Math.min(
        1,
        Math.max(0, (normalized as ManagedProduct).inventory ?? 1),
      ),
      maxPerUser: 1,
      availableInTurkiye: true,
      availableInternationally: false,
      freeShippingInTurkiye: true,
      paintedLive: true,
      ...((normalized as ManagedProduct).inventory === 0 &&
      normalized.status === "published"
        ? { status: "sold_out" as const, available: false }
        : {}),
      printOptions: undefined,
      fourthwallProductId: undefined,
      fourthwallProductUrl: undefined,
      fourthwallLinkType: undefined,
    } as T;
  }
  return normalized;
};
export const mergeProductRecord = <
  T extends ManagedProduct | StudioMailPackage,
>(
  existing: T,
  changes: Partial<T>,
  id: string,
  updatedAt = new Date().toISOString(),
  kind?: CatalogKind,
) =>
  canonicalize(
    {
      ...existing,
      ...changes,
      id,
      updatedAt,
    } as T,
    kind,
  );

export function isPermanentProductImage(value: string) {
  if (!value) return true;
  const normalized = value.trim();
  if (/^(blob:|data:)/i.test(normalized)) return false;
  return (
    (normalized.startsWith("/") && !normalized.startsWith("//")) ||
    /^https:\/\//i.test(normalized)
  );
}
const key = (kind: CatalogKind) =>
  kind === "originals"
    ? "originalProducts"
    : kind === "prints"
      ? "printProducts"
      : "studioMailPackages";
export const productRepository = {
  getSettings: () => loadShopSettings(),
  getOriginals: () => loadShopSettings().originalProducts,
  getPrints: () => loadShopSettings().printProducts,
  getStudioMailPackages: () => loadShopSettings().studioMailPackages,
  getAll: () => {
    const s = loadShopSettings();
    return [...s.originalProducts, ...s.printProducts, ...s.studioMailPackages];
  },
  getById: (kind: CatalogKind, id: string) => {
    const s = loadShopSettings();
    return (s[key(kind)] as Array<ManagedProduct | StudioMailPackage>).find(
      (x) => x.id === id,
    );
  },
  create: (kind: CatalogKind, product: ManagedProduct | StudioMailPackage) => {
    const s = loadShopSettings();
    const k = key(kind);
    if ((s[k] as any[]).some((x) => x.id === product.id))
      throw new Error("A product with this ID already exists");
    if (
      "imageUrl" in product &&
      !isPermanentProductImage(product.imageUrl || "")
    )
      throw new Error("Upload the image before saving this product");
    const saved = canonicalize(structuredClone(product), kind);
    (s[k] as any[]).push(saved);
    saveShopSettings(s);
    return saved;
  },
  update: (
    kind: CatalogKind,
    id: string,
    changes: Partial<ManagedProduct> | Partial<StudioMailPackage>,
  ) => {
    const s = loadShopSettings();
    const k = key(kind);
    const list = s[k] as any[];
    const index = list.findIndex((x) => x.id === id);
    if (index < 0) throw new Error("Product not found");
    if (
      "imageUrl" in changes &&
      changes.imageUrl !== list[index].imageUrl &&
      !isPermanentProductImage(String(changes.imageUrl || ""))
    )
      throw new Error("Upload the image before saving this product");
    list[index] = mergeProductRecord(
      list[index],
      changes as any,
      id,
      undefined,
      kind,
    );
    saveShopSettings(s);
    return list[index];
  },
  archive: (kind: CatalogKind, id: string) =>
    productRepository.update(kind, id, {
      status: "archived",
      ...(kind !== "studio-mail" ? { available: false } : {}),
    } as any),
  remove: (kind: CatalogKind, id: string) => {
    const s = loadShopSettings();
    const k = key(kind);
    const list = s[k] as Array<ManagedProduct | StudioMailPackage>;
    const index = list.findIndex((product) => product.id === id);
    if (index < 0) throw new Error("Product not found");
    const [removed] = list.splice(index, 1);
    if (
      kind === "studio-mail" &&
      s.mysteryMail.activeEditionId === id
    ) {
      s.mysteryMail.activeEditionId = undefined;
      s.mysteryMail.storefrontMode = "not-available-yet";
    }
    saveShopSettings(s);
    return removed;
  },
  replaceSettings: (settings: ShopSettings) => saveShopSettings(settings),
};
