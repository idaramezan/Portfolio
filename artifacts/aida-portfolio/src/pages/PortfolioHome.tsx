import { Link } from "wouter";
import { ArrowRight } from "lucide-react";
import { heroPortrait } from "@/lib/assets";
import { useShopSettings } from "@/hooks/use-shop-settings";
import { usePageMeta } from "@/hooks/use-page-meta";
import type {
  ManagedProduct,
} from "@/lib/store";
import { isPurchasable } from "@/lib/product-status";

const fallbackHero = "/assets/aida-green-gallery-hero.png";

export default function PortfolioHome() {
  const settings = useShopSettings();
  const content = settings.homepageContent;
  usePageMeta("Aeda Art | Original Paintings & Prints", "Original paintings and art prints by Aida Ramezani.");
  const originals = selectShowcaseProducts(
    settings.originalProducts.filter(
      (product) =>
        product.kind === "original" &&
        product.availableInTurkiye !== false &&
        isPurchasable(product),
    ),
    [
      ...(content.featuredOriginalId ? [content.featuredOriginalId] : []),
      ...(content.supportingOriginalIds || content.featuredOriginalIds),
    ],
  );
  const limitedPrints = selectShowcaseProducts(
    settings.printProducts.filter(
      (product) =>
        product.kind === "print" &&
        (product.category || "print") === "print" &&
        product.availableInTurkiye !== false &&
        isPurchasable(product),
    ),
    [
      ...(content.featuredPrintId ? [content.featuredPrintId] : []),
      ...(content.supportingPrintIds || content.featuredPrintIds),
    ],
  );

  return (
    <div className="weekly-home">
      <WeeklyHero
        fallback={{
          image: content.hero.image || fallbackHero,
          title: content.hero.headline,
          description: content.hero.supportingText,
        }}
      />
      {(originals.length > 0 || limitedPrints.length > 0) && (
        <div className="home-showcases">
          {originals.length > 0 && (
            <CommerceShowcase
              kind="original"
              eyebrow="ONE OF A KIND"
              title="Originals"
              description="One painting, one home. Original works made by Aida, available as individual pieces."
              products={originals}
              listingHref="/paintings"
              cta="View originals"
            />
          )}
          {limitedPrints.length > 0 && (
            <CommerceShowcase
              kind="print"
              eyebrow="SIGNED ART PRINTS"
              title="Limited Prints"
              description="Signed prints made from Aida’s original work, produced in limited editions for collectors."
              products={limitedPrints}
              listingHref="/shop?category=prints"
              cta="View limited prints"
            />
          )}
        </div>
      )}
      <section className="home-about-preview section-shell">
        <img
          src={content.about.portrait || heroPortrait}
          alt="Aida Ramezani"
          loading="lazy"
        />
        <div>
          <p className="portfolio-kicker">
            {content.about.eyebrow || "ABOUT AIDA"}
          </p>
          <h2>{content.about.headline}</h2>
          <p>{content.about.paragraph}</p>
          <Link className="portfolio-text-link" href={content.about.ctaUrl}>
            {content.about.cta}
            <ArrowRight />
          </Link>
        </div>
      </section>
    </div>
  );
}

function newestFirst(a: ManagedProduct, b: ManagedProduct) {
  const aDate = Date.parse(a.createdAt || a.updatedAt || "") || 0;
  const bDate = Date.parse(b.createdAt || b.updatedAt || "") || 0;
  return bDate - aDate || (a.displayOrder ?? 999) - (b.displayOrder ?? 999);
}

function selectShowcaseProducts(
  available: ManagedProduct[],
  selectedIds: string[],
) {
  const selected = selectedIds
    .map((id) => available.find((product) => product.id === id))
    .filter((product): product is ManagedProduct => Boolean(product))
    .filter(
      (product, index, all) =>
        all.findIndex((item) => item.id === product.id) === index,
    );
  const candidates = [...available]
    .sort(newestFirst)
    .filter(
      (product) =>
        !selected.some((item) => item.id === product.id) &&
        !selected.some((item) => item.imageUrl === product.imageUrl),
    );
  return [...selected, ...candidates].slice(0, 4);
}

function CommerceShowcase({
  kind,
  eyebrow,
  title,
  description,
  products,
  listingHref,
  cta,
}: {
  kind: "original" | "print";
  eyebrow: string;
  title: string;
  description: string;
  products: ManagedProduct[];
  listingHref: string;
  cta: string;
}) {
  const featured = products[0];
  const supporting = products.slice(1, 4);
  const productHref = (product: ManagedProduct) =>
    kind === "original"
      ? `/artworks/${product.slug || product.id}`
      : `/shop/prints/${product.slug || product.id}`;
  return (
    <section
      className={`home-showcase home-showcase--${kind} section-shell`}
    >
      <div className="home-showcase__copy">
        <p className="portfolio-kicker">{eyebrow}</p>
        <h2>{title}</h2>
        <p>{description}</p>
      </div>
      <Link
        className="home-showcase__media"
        href={productHref(featured)}
        aria-label={`${title}: ${featured.name}`}
      >
        <img
          src={featured.imageUrl}
          alt={featured.altText || featured.name}
          loading="lazy"
        />
      </Link>
      <div className="home-showcase__footer">
        {supporting.length > 0 && (
          <div
            className="home-showcase__previews"
            aria-label={`${title} artwork previews`}
          >
            {supporting.map((product) => (
              <Link
                key={product.id}
                href={productHref(product)}
                aria-label={`View ${product.name}`}
              >
                <img
                  src={product.imageUrl}
                  alt={product.altText || product.name}
                  loading="lazy"
                />
              </Link>
            ))}
          </div>
        )}
        <Link className="home-showcase__cta" href={listingHref}>
          {cta} <ArrowRight />
        </Link>
      </div>
    </section>
  );
}

function WeeklyHero({ fallback }: { fallback: { image: string; title: string; description: string } }) {
  return <section className="weekly-hero section-shell">
    <div className="weekly-hero__media"><img src={fallback.image} alt="Artwork by Aida Ramezani" fetchPriority="high" /></div>
    <div className="weekly-hero__copy"><p className="portfolio-kicker">AEDA ART</p><h1>{fallback.title}</h1><p>{fallback.description}</p></div>
  </section>;
}
