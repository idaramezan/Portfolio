import { printPreviewImages } from "@/lib/print-preview-images";
import "./prints-catalog.css";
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
  if (!destination) {
    return (
      <main className="prints-catalog">
        <header className="prints-catalog__title">
          <h1>{locale === "tr" ? "Baskılar ve Ürünler" : "Prints & Goods"}</h1>
        </header>
        <div
          className="section-shell storefront-catalog-skeleton"
          aria-label={t.loading}
        />
      </main>
    );
  }

  return (
    <main className="prints-catalog">
      <header className="prints-catalog__title"><h1>{locale === "tr" ? "Baskılar ve Ürünler" : "Prints & Goods"}</h1></header>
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
  const upcoming = visible.filter((product) => !isSoldOut(product) &&
    releases.find(product.id)?.status === "published");
  const available = visible.filter((product) => !product.releasePreview &&
    !releases.find(product.id) && !isSoldOut(product) &&
    (local || kind === "originals" || getFourthwallVariants(product, international.products, international.shopUrl)
      .some((option) => option.available && option.product?.available)));
  const availableExternal = externalProducts.filter((product) => product.available && !product.releasePreview && !releases.find(product.id));
  const soldOut = visible.filter((product) => {
    if (product.releasePreview || releases.find(product.id)) return false;
    if (isSoldOut(product)) return true;
    if (local || international.error || international.loading) return false;
    const options = getFourthwallVariants(product, international.products, international.shopUrl);
    return options.length > 0 && options.every((option) => option.product?.soldOut === true);
  });
  const soldOutExternal = international.error ? [] : externalProducts.filter((product) => product.soldOut && !product.releasePreview && !releases.find(product.id));
  return (
    <div className="prints-catalog__sections">
      {available.length || availableExternal.length ? (
        <section>
          <h2>{locale === "tr" ? "Şu anda satışta" : "Available now"}</h2>
          <div className="prints-catalog__grid">
          {available.map((product, index) => {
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
            const selectedSource = !local ? cardVariant?.product : undefined;
            const images = selectedSource && (!linked || selectedSource.id !== linked.id || product.category === "tshirt")
              ? [...new Set([cardVariant?.product?.primaryImage?.url, ...selectedSource.images.map((image) => image.url)].filter((url): url is string => Boolean(url)))]
              : printPreviewImages(product, local, selectedSource || linked);
            return (
              <EditorialProductCard
                key={product.id}
                href={href}
                image={images[0]}
                imageFallbacks={images.slice(1)}
                catalogImage
                imageEager={index < 3}
                alt={product.altText || product.name}
                imagePriority={index < 2}
                title={product.name}
                price={product.releasePreview || releases.find(product.id) ? undefined : price}
                metadata=""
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
          {availableExternal.map((product, index) => (
            <InternationalProductCard key={product.id} product={product} showMetadata={false} imagePriority={available.length + index < 2} imageEager={available.length + index < 3} />
          ))}
          </div>
        </section>
      ) : upcoming.length === 0 && !soldOut.length && !soldOutExternal.length ? <p>{empty}</p> : null}
      {upcoming.length > 0 && <section>
        <h2>{locale === "tr" ? "Yaklaşan satışlar" : "Upcoming Drops"}</h2>
        <div className="prints-catalog__grid">
          {upcoming.map((product, index) => {
            const linked = international.products.find((entry) => entry.id === product.fourthwallProductId);
            const images = printPreviewImages(product, local, linked);
            const firstSection = !available.length && !availableExternal.length;
            return <EditorialProductCard key={product.id}
              href={`/shop/prints/${product.slug || product.id}`}
              image={images[0]} imageFallbacks={images.slice(1)} catalogImage
              imageEager={firstSection && index < 3} imagePriority={firstSection && index < 2}
              alt={product.altText || product.name} title={product.name}
              metadata={locale === "tr" ? "Yakında satışta" : "Coming soon"} />;
          })}
        </div>
      </section>}
      {(soldOut.length > 0 || soldOutExternal.length > 0) && <section>
        <h2>{locale === "tr" ? "Tükendi" : "Sold out"}</h2>
        <div className="prints-catalog__grid">
          {soldOut.map((product) => <EditorialProductCard key={product.id} catalogImage
            href={`/shop/prints/${product.slug || product.id}`} image={product.imageUrl}
            alt={product.altText || product.name} title={product.name} metadata={locale === "tr" ? "Tükendi" : "Sold out"} />)}
          {soldOutExternal.map((product) => <EditorialProductCard key={product.id} catalogImage
            href={`/shop/fourthwall/${product.slug}`} image={product.primaryImage?.url}
            alt={product.primaryImage?.alt || product.name} title={product.name} metadata={locale === "tr" ? "Tükendi" : "Sold out"} />)}
        </div>
      </section>}
    </div>
  );
}
