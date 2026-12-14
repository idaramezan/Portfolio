import type { ManagedProduct } from "@/lib/store";
import type { InternationalProduct } from "@/lib/fourthwall";

export function printPreviewImages(
  product: ManagedProduct,
  isTürkiye: boolean,
  linked?: InternationalProduct,
) {
  const gallery = isTürkiye ? product.galleryImagesTurkiye : product.galleryImagesInternational;
  const candidates = [
    product.imageUrl,
    linked?.primaryImage?.url,
    ...(gallery ?? product.galleryImages ?? []),
    ...(linked?.images.map((image) => image.url) ?? []),
  ];
  const urls = [...new Set(candidates.filter((url): url is string => Boolean(url)))];
  const isStored = (url: string) => url.startsWith("/api/product-images/");
  return [...urls.filter(isStored), ...urls.filter((url) => !isStored(url))];
}
