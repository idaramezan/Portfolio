export interface InternationalProduct {
  releasePreview?: boolean;
  id: string;
  slug: string;
  name: string;
  description?: string;
  primaryImage?: { url: string; width?: number; height?: number; alt: string };
  images: { url: string; width?: number; height?: number; alt: string }[];
  price: { amount: number; currency: string; formatted: string };
  available: boolean;
  soldOut: boolean;
  manualAvailability?: "automatic" | "available" | "unavailable";
  updatedAt?: string;
  variants: {
    id: string;
    name: string;
    rawName?: string;
    images?: InternationalProduct["images"];
    attributes?: {
      description?: string;
      color?: { name: string; swatch?: string };
      size?: { name: string };
    };
    available: boolean;
    availabilityKnown?: boolean;
    manualAvailability?: "automatic" | "available" | "unavailable";
    price: { amount: number; currency: string; formatted: string };
  }[];
  externalUrl: string;
}
export interface InternationalResponse {
  enabled: boolean;
  products: InternationalProduct[];
  fetchedAt?: string;
  collection?: string;
  shopUrl: string | null;
  stale?: boolean;
  message?: string;
}
export async function getInternationalProducts(
  signal?: AbortSignal,
): Promise<InternationalResponse> {
  const password = window.location.pathname.startsWith("/admin") ? sessionStorage.getItem("aida-admin-password") : null;
  const response = await fetch("/api/international", {
    signal, cache: "no-store",
    headers: password ? { "x-admin-password": password } : undefined,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok)
    throw Object.assign(new Error("International collection unavailable"), {
      fallback: data,
    });
  if (!Array.isArray(data.products))
    throw new Error("Invalid international product response");
  return data;
}
const catalogueRequests = new Map<boolean, { expires: number; request: Promise<InternationalResponse> }>();
export function invalidateInternationalProducts() { catalogueRequests.clear(); }
export function getInternationalProductsCached() {
  const admin = window.location.pathname.startsWith("/admin") && Boolean(sessionStorage.getItem("aida-admin-password"));
  const cached = catalogueRequests.get(admin);
  if (cached && cached.expires > Date.now()) return cached.request;
  const request = getInternationalProducts().catch((error) => {
    if (catalogueRequests.get(admin)?.request === request) catalogueRequests.delete(admin);
    throw error;
  });
  catalogueRequests.set(admin, { expires: Date.now() + 60_000, request });
  return request;
}
export function isSafeFourthwallUrl(value: string, shopUrl: string | null) {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:") return false;
    if (!shopUrl) return false;
    return url.hostname === new URL(shopUrl).hostname;
  } catch {
    return false;
  }
}
