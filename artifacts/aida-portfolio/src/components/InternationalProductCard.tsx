import EditorialProductCard from "@/components/EditorialProductCard";
import type { InternationalProduct } from "@/lib/fourthwall";
import { trackAnalytics } from "@/lib/analytics";

export default function InternationalProductCard({
  product,
  imagePriority = false,
  imageEager = false,
  showMetadata = true,
}: {
  product: InternationalProduct;
  imagePriority?: boolean;
  imageEager?: boolean;
  showMetadata?: boolean;
  compact?: boolean;
}) {
  const prices = new Set(
    product.variants.map((variant) => variant.price.formatted),
  );
  return (
    <EditorialProductCard
      href={`/shop/fourthwall/${product.slug}`}
      catalogImage={!showMetadata}
      imageEager={imageEager}
      imageFallbacks={product.images.slice(1).map((image) => image.url)}
      imagePriority={imagePriority}
      image={product.primaryImage?.url}
      alt={product.primaryImage?.alt || product.name}
      title={product.name}
      price={product.releasePreview ? undefined : product.price.formatted}
      pricePrefix={prices.size > 1 ? "FROM" : undefined}
      metadata={product.releasePreview ? "Coming soon" : showMetadata ? `PRINT · ${product.soldOut ? "SOLD" : "AVAILABLE"}` : ""}
      status={product.soldOut ? "sold" : "available"}
      onNavigate={() =>
        trackAnalytics("fourthwall_product_clicked", {
          entityType: "fourthwall",
          entityId: product.id,
          entityName: product.name,
        })
      }
    />
  );
}
