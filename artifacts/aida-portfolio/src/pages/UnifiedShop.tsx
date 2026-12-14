import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useSearch } from "wouter";
import EditorialProductCard from "@/components/EditorialProductCard";
import InternationalProductCard from "@/components/InternationalProductCard";
import Money from "@/components/Money";
import ProductPrice from "@/components/ProductPrice";
import { useInternationalProducts } from "@/hooks/use-international";
import { usePageMeta } from "@/hooks/use-page-meta";
import { useShopSettings } from "@/hooks/use-shop-settings";
import { useProductDrops } from "@/hooks/use-product-drops";
import { useToast } from "@/hooks/use-toast";
import { trackAnalytics } from "@/lib/analytics";
import { isSafeFourthwallUrl } from "@/lib/fourthwall";
import {
  getFourthwallVariants,
  getLowestFourthwallVariant,
  hasConfiguredFourthwallOptions,
} from "@/lib/fourthwall-variants";
import { useLocale } from "@/lib/locale";
import { resolveProductPresentation } from "@/lib/product-presentation";
import { isPubliclyVisible, isSoldOut } from "@/lib/product-status";
import {
  DestinationControl,
  useShippingDestination,
  type ShippingDestination,
} from "@/lib/shipping-destination";
import { addItemToCart, type ManagedProduct } from "@/lib/store";
import { isAceoProduct } from "@/lib/turkiye-products";
import { compareProductDisplayOrder } from "@/lib/product-order";

type Category = "prints" | "mail-club" | "animation-merch";

const copy = {
  en: {
    heroEye: "PRINTS & EDITIONS",
    heroTitle: "Works to keep.",
    heroBody: "Art prints, Mail Club editions and selected animation pieces.",
    loading: "Loading shop",
    empty: "No pieces are available in this collection right now.",
    available: "AVAILABLE",
    sold: "SOLD",
    add: "Add to basket",
    added: "Added to the basket",
    external: "Shop this piece",
    categories: {
      prints: [
        "ART PRINTS",
        "Prints",
        "Art prints made from Aida's original work.",
      ],
      "mail-club": [
        "MAIL CLUB",
        "A little art post, just for the people who keep it.",
        "A small envelope of art, notes and little things made to keep. Each edition is created once, sent to a small circle of collectors, and never repeated.",
      ],
      "animation-merch": [
        "FROM THE ANIMATION SERIES",
        "Animation Merch",
        "Wearable and useful little pieces from the world of Aida's animation characters.",
      ],
    },
    labels: {
      prints: "Prints",
      "mail-club": "Mail Club",
      "animation-merch": "Animation Merch",
    },
    mailOnce:
      "Some pieces will never be released separately. Each edition is made once, then it becomes part of the people who received it.",
    availableFor: "AVAILABLE FOR",
    days: "DAYS",
    hours: "HOURS",
    minutes: "MIN",
    mailAdd: "Add this edition to basket",
    mailShipping: "Free shipping in Türkiye",
  },
  tr: {
    heroEye: "BASKILAR & EDİSYONLAR",
    heroTitle: "Saklanacak işler.",
    heroBody:
      "Sanat baskıları, Mail Club edisyonları ve seçili animasyon ürünleri.",
    loading: "Mağaza yükleniyor",
    empty: "Bu koleksiyonda şu anda erişilebilir ürün yok.",
    available: "MEVCUT",
    sold: "SATILDI",
    add: "Sepete ekle",
    added: "Sepete eklendi",
    external: "Ürünü incele",
    categories: {
      prints: [
        "SANAT BASKILARI",
        "Baskılar",
        "Aida'nın orijinal eserlerinden hazırlanan sanat baskıları.",
      ],
      "mail-club": [
        "MAIL CLUB",
        "Saklayanlara özel, küçük bir sanat postası.",
        "Saklamak için hazırlanmış sanat, notlar ve küçük parçalardan oluşan bir zarf. Her edisyon bir kez hazırlanır, küçük bir koleksiyoner çevresine gönderilir ve tekrarlanmaz.",
      ],
      "animation-merch": [
        "ANİMASYON SERİSİNDEN",
        "Animasyon Ürünleri",
        "Aida'nın animasyon karakterleri dünyasından giyilebilir ve kullanışlı küçük parçalar.",
      ],
    },
    labels: {
      prints: "Baskılar",
      "mail-club": "Mail Club",
      "animation-merch": "Animasyon Ürünleri",
    },
    mailOnce:
      "Bazı parçalar ayrı olarak hiçbir zaman yayınlanmaz. Her edisyon bir kez hazırlanır ve sonra onu alan insanların hikâyesine katılır.",
    availableFor: "KALAN SÜRE",
    days: "GÜN",
    hours: "SAAT",
    minutes: "DK",
    mailAdd: "Bu edisyonu sepete ekle",
    mailShipping: "Türkiye'de ücretsiz kargo",
  },
} as const;

export default function UnifiedShop({
  embeddedAsHomepage = false,
}: { embeddedAsHomepage?: boolean } = {}) {
  const { locale } = useLocale();
  const t = copy[locale];
  const settings = useShopSettings();
  const international = useInternationalProducts();
  const { destination, loading: destinationLoading } = useShippingDestination();
  const { toast } = useToast();
  const [, navigate] = useLocation();
  const search = useSearch();
  const activeRef = useRef<HTMLButtonElement>(null);
  const [now, setNow] = useState(Date.now());
  const local = destination?.countryCode === "TR";

  const currentMail = settings.mailClubEnabled
    ? settings.mailClubEditions.find((edition) => {
        const start = edition.availabilityStart
          ? Date.parse(edition.availabilityStart)
          : 0;
        const end = edition.availabilityEnd
          ? Date.parse(edition.availabilityEnd)
          : Infinity;
        return (
          edition.current &&
          edition.enabled &&
          edition.status === "published" &&
          edition.stock > 0 &&
          now >= start &&
          now < end
        );
      })
    : undefined;
  const merch = international.products.filter(
    (product) =>
      settings.animationMerchProductIds.includes(product.id) &&
      ((product.available && product.externalUrl) || product.releasePreview),
  );
  const categories = useMemo(() => {
    const values: Category[] = ["prints"];
    if (local) {
      if (currentMail) values.push("mail-club");
    }
    if (merch.length) values.push("animation-merch");
    return values;
  }, [local, currentMail, merch.length]);
  const requested = new URLSearchParams(search).get(
    "category",
  ) as Category | null;
  const category: Category =
    requested && categories.includes(requested) ? requested : "prints";

  usePageMeta(
    locale === "tr"
      ? "Atölyeyi keşfet | Aeda Art"
      : "Shop the Studio | Aeda Art",
    t.heroBody,
    !embeddedAsHomepage,
  );
  useEffect(() => {
    trackAnalytics("shop_view", {
      metadata: { countryCode: destination?.countryCode || "unknown" },
    });
  }, []);
  useEffect(() => {
    if (!currentMail?.availabilityEnd) return;
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, [currentMail?.availabilityEnd]);
  useEffect(() => {
    if (destinationLoading || international.loading) return;
    if (requested && !categories.includes(requested))
      navigate("/shop?category=prints", { replace: true });
  }, [
    categories,
    destinationLoading,
    international.loading,
    navigate,
    requested,
  ]);
  useEffect(() => {
    activeRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "nearest",
      inline: "center",
    });
  }, [category]);

  if (!destination) {
    return (
      <main className="unified-shop">
        <header className="catalog-title section-shell">
          <h1>{locale === "tr" ? "Sınırlı Baskılar" : "Limited Prints"}</h1>
        </header>
        <div
          className="section-shell storefront-catalog-skeleton"
          aria-label={t.loading}
        />
      </main>
    );
  }

  const intro = t.categories[category];
  const add = (item: Parameters<typeof addItemToCart>[0], max: number) => {
    const result = addItemToCart(item, max, "TR");
    toast({
      title: result.ok ? t.added : result.reason || t.empty,
      description: result.ok ? item.title : undefined,
      duration: 3000,
      className: result.ok
        ? "border-green/30 bg-[#edf6ed] text-ink"
        : undefined,
    });
  };

  return (
    <main className="unified-shop">
      {category === "prints" ? (
        <header className="catalog-title section-shell">
          <h1>{locale === "tr" ? "Sınırlı Baskılar" : "Limited Prints"}</h1>
        </header>
      ) : (
        <>
          <header className="section-shell unified-shop__header">
            <p className="eyebrow">{t.heroEye}</p>
            <h1>{t.heroTitle}</h1>
            <p>{t.heroBody}</p>
            <DestinationControl compact />
          </header>
          <div className="unified-shop__rail-wrap">
            <nav
              className="section-shell unified-shop__filters"
              aria-label={
                locale === "tr" ? "Mağaza kategorileri" : "Shop categories"
              }
            >
              {categories.map((value) => (
                <button
                  ref={category === value ? activeRef : undefined}
                  type="button"
                  key={value}
                  onClick={() => navigate(`/shop?category=${value}`)}
                  aria-current={category === value ? "page" : undefined}
                >
                  {t.labels[value]}
                </button>
              ))}
            </nav>
          </div>
          <section className="section-shell unified-shop__collection-intro">
            <p className="eyebrow">{intro[0]}</p>
            <h2>{intro[1]}</h2>
            <p>{intro[2]}</p>
          </section>
        </>
      )}

      {category === "prints" && (
        <ProductCatalogue
          products={settings.printProducts
            .filter(
              (product) =>
                isPubliclyVisible(product) && !isAceoProduct(product),
            )
            .sort(compareProductDisplayOrder)}
          kind="prints"
          destination={destination!}
          locale={locale}
          international={international}
          empty={t.empty}
          sold={t.sold}
          externalProducts={international.products.filter(
            (product) =>
              !local &&
              !settings.animationMerchProductIds.includes(product.id) &&
              !settings.limitedEditionGroups.some((group) =>
                group.units.some(
                  (unit) => unit.fourthwallProductId === product.id,
                ),
              ) &&
              !settings.printProducts.some(
                (localProduct) =>
                  localProduct.fourthwallProductId === product.id ||
                  localProduct.fourthwallVariants?.some(
                    (variant) => variant.fourthwallProductId === product.id,
                  ),
              ),
          )}
        />
      )}
      {category === "mail-club" && currentMail && (
        <section className="commerce-feature commerce-feature--mail section-shell unified-shop__mail">
          <img
            src={currentMail.coverImage}
            alt={
              locale === "tr" && currentMail.altTextTr
                ? currentMail.altTextTr
                : currentMail.altText
            }
          />
          <div className="commerce-feature__panel">
            <p className="eyebrow">{currentMail.monthYear}</p>
            <h2>
              {locale === "tr" && currentMail.titleTr
                ? currentMail.titleTr
                : currentMail.title}
            </h2>
            <p>
              {locale === "tr" && currentMail.descriptionTr
                ? currentMail.descriptionTr
                : currentMail.description}
            </p>
            <p>{t.mailOnce}</p>
            <MailCountdown
              end={currentMail.availabilityEnd}
              now={now}
              text={t}
            />
            <div className="mail-club-price-block">
              <ProductPrice
                regularPriceMinor={currentMail.priceMinor}
                currency="TRY"
                sale={currentMail.sale}
                presentation="mail-club"
              />
              <p>{t.mailShipping}</p>
            </div>
            <button
              type="button"
              onClick={() =>
                add(
                  {
                    id: `mail-club-${currentMail.id}`,
                    productId: currentMail.id,
                    kind: "mail-club",
                    title: currentMail.title,
                    imageUrl: currentMail.coverImage,
                    priceUsdCents: currentMail.priceMinor,
                    canonicalCurrency: "TRY",
                    canonicalPriceMinor: currentMail.priceMinor,
                    quantity: 1,
                    metadata: {
                      editionTitle: currentMail.title,
                      editionMonth: currentMail.monthYear,
                    },
                  },
                  currentMail.stock,
                )
              }
            >
              {t.mailAdd}
            </button>
          </div>
        </section>
      )}

      {category === "animation-merch" && (
        <section className="section-shell unified-shop__catalog">
          <div className="shop-merch-grid">
            {merch.map((product) => (
              <a
                key={product.id}
                href={`/shop/fourthwall/${product.slug}`}
                className="shop-merch-card"
                aria-label={`${product.name}, ${t.external}`}
                onClick={() =>
                  trackAnalytics("animation_merch_clicked", {
                    entityId: product.id,
                    metadata: {
                      locale,
                      shippingCountry: destination?.countryCode || "unknown",
                    },
                  })
                }
              >
                <img
                  src={product.primaryImage?.url}
                  alt={product.primaryImage?.alt || product.name}
                  loading="lazy"
                />
                <div>
                  <h3>{product.name}</h3>
                  <span>{product.releasePreview ? (locale === "tr" ? "Yakında satışta" : "Coming soon") : product.price.formatted}</span>
                </div>
                <p>
                  {t.labels["animation-merch"]} · {t.external} →
                </p>
              </a>
            ))}
          </div>
        </section>
      )}
    </main>
  );
}

function ProductCatalogue({
  products,
  kind,
  destination,
  locale,
  international,
  empty,
  sold,
  externalProducts = [],
}: {
  products: ManagedProduct[];
  kind: "prints" | "originals";
  destination: ShippingDestination;
  locale: "en" | "tr";
  international: ReturnType<typeof useInternationalProducts>;
  empty: string;
  sold: string;
  externalProducts?: ReturnType<typeof useInternationalProducts>["products"];
}) {
  const local = destination.countryCode === "TR";
  const releases = useProductDrops();
  const visible =
    kind === "originals"
      ? products
      : products.filter((product) =>
          local
            ? product.availableInTurkiye !== false
            : product.releasePreview || hasConfiguredFourthwallOptions(product),
        );
  return (
    <section className="section-shell unified-shop__catalog">
      {visible.length || externalProducts.length ? (
        <div className="unified-product-grid catalog-gallery-grid">
          {visible.map((product, index) => {
            if (product.releasePreview || releases.find(product.id))
              return <EditorialProductCard key={product.id}
                href={`/shop/prints/${product.slug || product.id}`}
                image={product.imageUrl}
                alt={product.altText || product.name}
                imagePriority={index < 3}
                title={product.name}
                metadata={locale === "tr" ? "Yakında satışta" : "Coming soon"} />;
            const linked = international.products.find(
              (item) => item.id === product.fourthwallProductId,
            );
            const fallback =
              product.fourthwallProductUrl &&
              isSafeFourthwallUrl(
                product.fourthwallProductUrl,
                international.shopUrl,
              )
                ? product.fourthwallProductUrl
                : "";
            const variants = getFourthwallVariants(
              product,
              international.products,
              international.shopUrl,
            );
            const cardVariant = getLowestFourthwallVariant(variants);
            const presentation = resolveProductPresentation(
              product,
              destination,
              cardVariant?.product || linked,
              cardVariant?.href || fallback,
            );
            const href =
              !releases.find(product.id) && !local && product.category === "tshirt" && linked?.slug
                ? `/shop/fourthwall/${linked.slug}`
                : kind === "originals"
                  ? `/artworks/${product.slug || product.id}`
                  : `/shop/prints/${product.slug || product.id}`;
            const price =
              kind === "originals" ? undefined : presentation.amountMinor !==
                  null && presentation.currency ? (
                local ? (
                  <ProductPrice
                    regularPriceMinor={presentation.amountMinor}
                    currency={presentation.currency}
                    sale={product.sale}
                    compact
                  />
                ) : (
                  <Money
                    baseAmountUsdCents={presentation.amountMinor}
                    canonicalCurrency={presentation.currency}
                  />
                )
              ) : (
                presentation.externalPrice || undefined
              );
            return (
              <EditorialProductCard
                key={product.id}
                href={href}
                image={
                  cardVariant?.product?.primaryImage?.url || product.imageUrl
                }
                alt={product.altText || product.name}
                imagePriority={index < 3}
                title={product.name}
                price={product.releasePreview || releases.find(product.id) ? undefined : price}
                metadata={product.releasePreview || releases.find(product.id)
                  ? (locale === "tr" ? "Yakında satışta" : "Coming soon")
                  : `${kind === "originals" ? (locale === "tr" ? "ORİJİNAL" : "ORIGINAL") : locale === "tr" ? "BASKI" : "PRINT"} · ${isSoldOut(product) ? sold : locale === "tr" ? "MEVCUT" : "AVAILABLE"}`}
                status={isSoldOut(product) ? "sold" : presentation.availability}
                onNavigate={() =>
                  trackAnalytics("product_view", {
                    entityId: product.id,
                    entityName: product.name,
                  })
                }
              />
            );
          })}
          {externalProducts.map((product) => (
            <InternationalProductCard key={product.id} product={product} />
          ))}
        </div>
      ) : (
        <p className="unified-shop__empty">{empty}</p>
      )}
    </section>
  );
}

function MailCountdown({
  end,
  now,
  text,
}: {
  end?: string;
  now: number;
  text: typeof copy.en | typeof copy.tr;
}) {
  if (!end) return null;
  const remaining = Math.max(0, Date.parse(end) - now);
  const days = Math.floor(remaining / 86_400_000);
  const hours = Math.floor((remaining % 86_400_000) / 3_600_000);
  const minutes = Math.floor((remaining % 3_600_000) / 60_000);
  return (
    <div className="mail-club-countdown">
      <span>{text.availableFor}</span>
      <strong>
        {String(days).padStart(2, "0")} {text.days} ·{" "}
        {String(hours).padStart(2, "0")} {text.hours} ·{" "}
        {String(minutes).padStart(2, "0")} {text.minutes}
      </strong>
    </div>
  );
}
