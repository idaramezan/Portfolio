import { linkedOriginal, originalTryPrice } from "@/lib/linked-original";
import { useShopSettings } from "@/hooks/use-shop-settings";
import { usePageMeta } from "@/hooks/use-page-meta";
import { isPubliclyVisible, isSoldOut } from "@/lib/product-status";
import { compareProductDisplayOrder } from "@/lib/product-order";
import { Link } from "wouter";
import ProgressiveImage from "@/components/ProgressiveImage";
import { useShippingDestination } from "@/lib/shipping-destination";
import { useServerNow } from "@/hooks/use-server-now";
import { calculateProductSale } from "@/lib/product-sale";
import {
  formatCurrencyMinor,
  useCurrency,
} from "@/lib/currency";

export function PaintingsIndex({ embeddedAsHomepage = false }: { embeddedAsHomepage?: boolean } = {}) {
  const settings = useShopSettings();
  const { isTürkiye } = useShippingDestination();
  const { rate } = useCurrency();
  const now = useServerNow();
  const originals = [...settings.originalProducts]
    .filter((item) => {
      const parent = linkedOriginal(settings.printProducts, item.id);
      return (!parent || (parent.offerOriginalArtwork && parent.showOriginalArtwork)) &&
        (item.releasePreview || (isPubliclyVisible(item) && !isSoldOut(item)));
    })
    .sort(compareProductDisplayOrder);

  usePageMeta(
    "Available Original Paintings | Aeda Art",
    "Explore all currently available original paintings by Aida Ramezani.",
    !embeddedAsHomepage,
  );

  return (
    <main className="portfolio-page originals-index">
      <header className="catalog-title section-shell">
        <h1>Originals</h1>
      </header>
      <section
        className="originals-editorial-list section-shell"
        aria-label="Available originals"
      >
        {originals.map((artwork, index) => {
          const href = `/artworks/${artwork.slug || artwork.id}`;
          const convertedPrice = artwork.releasePreview ? null : originalTryPrice(artwork, rate);
          const pricing =
            convertedPrice == null
              ? null
              : calculateProductSale(convertedPrice, artwork.sale, now);
          const discounted = Boolean(pricing && pricing.percentage > 0);
          return (
            <article className="originals-editorial-item" key={artwork.id}>
              <Link className="originals-editorial-item__media" href={href}>
                <ProgressiveImage
                  src={artwork.imageUrl}
                  alt={artwork.altText || artwork.name}
                  priority={index === 0}
                  sizes="(max-width: 760px) 92vw, 65vw"
                />
              </Link>
              <div className="originals-editorial-item__details">
                {isTürkiye && pricing && (
                  <span
                    className={`original-discount-badge ${discounted ? "original-discount-badge--active" : "original-discount-badge--standard"}`}
                  >
                    {discounted
                      ? `${pricing!.percentage}% OFF`
                      : "STANDARD PRICE"}
                  </span>
                )}
                <h2>
                  {artwork.name}
                  {artwork.year ? `, ${artwork.year}` : ""}
                </h2>
                {artwork.releasePreview && <p>Coming soon</p>}
                {artwork.dimension && <p>{artwork.dimension}</p>}
                {artwork.artworkSurface && (
                  <p>{artwork.artworkSurface.toUpperCase()}</p>
                )}
                {isTürkiye && pricing && (
                  <div className="originals-editorial-item__price">
                    {discounted && (
                      <s>
                        {formatCurrencyMinor(
                          pricing.regularPriceMinor,
                          "TRY",
                        )}
                      </s>
                    )}
                    <strong>
                      {formatCurrencyMinor(pricing.finalPriceMinor, "TRY")}
                    </strong>
                    {discounted && (
                      <small>{pricing.percentage}% off</small>
                    )}
                  </div>
                )}
                <Link href={href}>View full details →</Link>
              </div>
            </article>
          );
        })}
        {!originals.length && (
          <p className="portfolio-empty">
            No originals are currently available.
          </p>
        )}
      </section>
    </main>
  );
}
