import { useEffect, useMemo, useState } from "react";
import { Link, useRoute } from "wouter";
import { Check, Minus, PackageCheck, Plus } from "lucide-react";
import { useShopSettings } from "@/hooks/use-shop-settings";
import { useProductDrops } from "@/hooks/use-product-drops";
import ProductDropSignup from "@/components/ProductDropSignup";
import { useInternationalProducts } from "@/hooks/use-international";
import { usePageMeta } from "@/hooks/use-page-meta";
import { useLocale } from "@/lib/locale";
import { isSafeFourthwallUrl } from "@/lib/fourthwall";
import { isPubliclyVisible, isSoldOut } from "@/lib/product-status";
import { trackAnalytics } from "@/lib/analytics";
import type { Market } from "@/lib/market";
import {
  DestinationControl,
  useShippingDestination,
} from "@/lib/shipping-destination";
import ProductImageLightbox from "@/components/ProductImageLightbox";
import RelatedProducts from "@/components/RelatedProducts";
import {
  calculatePrintPrice,
  calculateTurkiyeOrderShipping,
  formatPrintSize,
  getFinishPriceDifference,
  getDefaultTshirtColor,
  getProductCapabilities,
  getPrintConfigurationKey,
  isAceoProduct,
  normalizeTshirtColors,
  TURKIYE_FLAT_SHIPPING_MINOR,
  type PrintFraming,
} from "@/lib/turkiye-products";
import InternationalFormatSelector, {
  type SelectedFourthwallMedia,
} from "@/components/InternationalFormatSelector";
import Money from "@/components/Money";
import { addItemToCart } from "@/lib/store";
import { calculateProductSale } from "@/lib/product-sale";
import { useToast } from "@/hooks/use-toast";

const detailCopy = {
  en: {
    backPrints: "← Back to prints",
    eyebrow: "MADE FROM AIDA’S ORIGINAL ART",
    day: "DAY",
    short: "About this window",
    printInfo: "PRINT INFORMATION",
    available:
      "This signed print is available to order in Türkiye and internationally.",
    buy: "Buy this print",
    chooser: "Where should we send your print?",
    chooserBody:
      "Choose where you’re ordering from and we’ll take you to the right checkout.",
    trLabel: "TÜRKİYE",
    trTitle: "I’m in Türkiye",
    trBody: "Order directly from Aida.",
    trNote: "Prices and delivery will be shown in TRY.",
    trCta: "Continue in Türkiye",
    intLabel: "OUTSIDE TÜRKİYE",
    intTitle: "I’m outside Türkiye",
    intBody: "Order the international version through Aida’s Fourthwall shop.",
    intNote: "International pricing and delivery are shown on Fourthwall.",
    intCta: "Get this print",
    coming: "International edition coming soon",
    comingBody: "This print isn’t available internationally yet.",
    unavailable: "Currently unavailable",
  },
  tr: {
    backPrints: "← Baskılara dön",
    eyebrow: "AIDA’NIN ORİJİNAL RESMİNDEN",
    day: "GÜN",
    short: "Bu pencerenin hikâyesi",
    printInfo: "BASKI BİLGİLERİ",
    available:
      "Bu imzalı baskı Türkiye’den ve uluslararası olarak sipariş edilebilir.",
    buy: "Bu baskıyı satın al",
    chooser: "Baskını nereye gönderelim?",
    chooserBody:
      "Sipariş verdiğin bölgeyi seç, seni doğru ödeme ve teslimat adımına yönlendirelim.",
    trLabel: "TÜRKİYE",
    trTitle: "Türkiye'deyim",
    trBody: "Doğrudan Aida'dan sipariş ver.",
    trNote: "Fiyatlar ve teslimat bilgileri TRY olarak gösterilir.",
    trCta: "Türkiye siparişine devam et",
    intLabel: "TÜRKİYE DIŞI",
    intTitle: "Türkiye dışındayım",
    intBody:
      "Uluslararası baskıyı Aida'nın Fourthwall mağazasından sipariş ver.",
    intNote: "Uluslararası fiyatlandırma ve teslimat Fourthwall'da gösterilir.",
    intCta: "Uluslararası siparişe devam et",
    coming: "Uluslararası baskı yakında",
    comingBody: "Bu baskı henüz uluslararası olarak satışta değil.",
    unavailable: "Şu anda mevcut değil",
  },
} as const;

export default function PrintDetail({ market: _market }: { market: Market }) {
  const [, canonicalParams] = useRoute("/shop/prints/:slug");
  const [, legacyParams] = useRoute("/shop/:market/prints/:slug");
  const params = canonicalParams || legacyParams;
  const settings = useShopSettings();
  const releases = useProductDrops();
  const international = useInternationalProducts();
  const { locale } = useLocale();
  const c = detailCopy[locale];
  const [sizeId, setSizeId] = useState("");
  const [framing, setFraming] = useState<PrintFraming>("unframed");
  const [colorId, setColorId] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [added, setAdded] = useState(false);
  const [purchaseError, setPurchaseError] = useState("");
  const [internationalMedia, setInternationalMedia] = useState<
    (SelectedFourthwallMedia & { productId: string }) | null
  >(null);
  const { toast } = useToast();
  const { destination, isTürkiye, openDestination } = useShippingDestination();
  const product = settings.printProducts.find(
    (item) =>
      (item.slug || item.id) === params?.slug &&
      isPubliclyVisible(item) &&
      !isAceoProduct(item),
  );
  const availableSizes = useMemo(
    () =>
      [...(product?.printOptions?.sizes || [])]
        .filter((size) => size.available)
        .sort((a, b) => a.displayOrder - b.displayOrder),
    [product],
  );
  useEffect(() => {
    if (!product) return;
    setSizeId(
      availableSizes.find((size) => size.isBaseSize)?.id ||
        availableSizes[0]?.id ||
        "",
    );
    setFraming(
      product.printOptions?.framing.unframedAvailable ? "unframed" : "framed",
    );
    setColorId(getDefaultTshirtColor(product.tshirtOptions)?.id || "");
    setQuantity(1);
    setAdded(false);
    setPurchaseError("");
  }, [product?.id, availableSizes]);
  const query = new URLSearchParams(window.location.search);
  const defaultBack = "/shop?category=prints";
  const preview = Boolean(product && (product.releasePreview || releases.find(product.id)));
  const drop = product && (releases.find(product.id) || (product.releasePreview ? releases.known(product.id) : undefined));

  usePageMeta(
    product
      ? `${product.name} | ${product.category === "tshirt" ? "T-shirt" : "Art Print"} | Aeda Art`
      : "Print unavailable | Aeda Art",
    (!preview && (product?.fullDescription ||
      product?.description)) ||
      "View prints and studio goods by Aeda Art.",
  );
  if (!product)
    return (
      <section className="section-shell">
        <p className="eyebrow">Prints &amp; Studio Goods</p>
        <h1 className="mt-4 text-5xl">
          This product is not available in this market.
        </h1>
        <Link href={defaultBack} className="button-primary mt-7">
          Browse available products
        </Link>
      </section>
    );

  if (preview)
    return (
      <section className="section-shell print-story-detail">
        <Link href={defaultBack} className="button-link print-story-detail__back">{c.backPrints}</Link>
        <div className="print-story-detail__layout">
          <div className="print-story-detail__media">
            <ProductImageLightbox images={[...new Set([
              product.imageUrl,
              ...(isTürkiye
                ? product.galleryImagesTurkiye ?? product.galleryImages ?? []
                : product.galleryImagesInternational ?? product.galleryImages ?? []),
            ])].filter(Boolean).map((src) => ({ src, alt: product.altText || product.name }))} />
          </div>
          <article className="print-story-detail__story">
            <h1>{product.name}</h1>
            {drop ? <ProductDropSignup key={drop.id} drop={drop} now={releases.now} productId={product.id}
              locale={locale} country={destination?.countryCode} /> : <p className="eyebrow">
              {locale === "tr" ? "YAKINDA SATIŞTA" : "COMING SOON"}
            </p>}
          </article>
        </div>
      </section>
    );

  const shortDescription = product.description;
  const fullDescription = product.fullDescription || product.description;
  const requestedEditionId = query.get("limited");
  const limitedEdition = settings.limitedEditionGroups.find(
    (item) =>
      item.productId === product.id &&
      item.editionEnabled !== false &&
      (!requestedEditionId || item.id === requestedEditionId),
  );
  const limitedCollection = limitedEdition
    ? settings.weeklyLimitedCollections.find((item) =>
        item.editionGroupIds.includes(limitedEdition.id),
      )
    : undefined;
  const editionDeadline =
    limitedCollection?.endAt || limitedEdition?.releaseEnd;
  const editionClosed = Boolean(
    limitedEdition &&
    (["closed", "archived"].includes(limitedEdition.status) ||
      (editionDeadline && Date.now() >= Date.parse(editionDeadline))),
  );
  const editionRemaining = limitedEdition
    ? limitedEdition.units.filter((unit) => unit.status === "available").length
    : 0;
  const linked = international.products.find(
    (item) => item.id === product.fourthwallProductId,
  );
  const fallback =
    product.fourthwallProductUrl &&
    isSafeFourthwallUrl(product.fourthwallProductUrl, international.shopUrl)
      ? product.fourthwallProductUrl
      : "";
  const internationalHref = linked?.externalUrl || fallback;
  const internationalAvailable = Boolean(
    internationalHref && (linked ? linked.available : true),
  );
  const sold = isSoldOut(product);
  const capabilities = getProductCapabilities(product.category);
  const tshirtColors = normalizeTshirtColors(product.tshirtOptions);
  const selectedColor =
    tshirtColors.find((color) => color.id === colorId) || null;
  const size =
    availableSizes.find((option) => option.id === sizeId) ||
    availableSizes.find((option) => option.isBaseSize) ||
    availableSizes[0];
  const formattedSize = size ? formatPrintSize(size) : null;
  const baseSale = calculateProductSale(product.priceUsdCents, product.sale);
  const frameAdditional =
    product.printOptions?.framing.frameAdditionalPriceUsdCents || 0;
  const sizeAdditional = size?.additionalPriceUsdCents || 0;
  const originalPrintUnit = product.priceUsdCents + sizeAdditional;
  const discountedPrintUnit = baseSale.finalPriceMinor + sizeAdditional;
  const pricing =
    capabilities.isArtPrint && size && product.printOptions
      ? calculatePrintPrice({
          basePriceCents: baseSale.finalPriceMinor,
          sizePriceDifferenceCents: sizeAdditional,
          finishPriceDifferenceCents: getFinishPriceDifference(
            product.printOptions,
            framing,
          ),
          quantity,
        })
      : {
          unitPriceCents: baseSale.finalPriceMinor,
          lineTotalCents: baseSale.finalPriceMinor * quantity,
        };
  const shipping = calculateTurkiyeOrderShipping(pricing.lineTotalCents);
  const shippingSavings =
    pricing.lineTotalCents > 0 && shipping === 0
      ? TURKIYE_FLAT_SHIPPING_MINOR
      : 0;
  const productSavings = baseSale.discountAmountMinor * quantity;
  const totalSavings = productSavings + shippingSavings;
  const orderTotal = pricing.lineTotalCents + shipping;
  const maximum = limitedEdition
    ? 1
    : Math.max(
        1,
        Math.min(
          product.maxPerUser || 1,
          product.inventory ?? product.maxPerUser ?? 1,
        ),
      );
  const hasPurchasableConfiguration = capabilities.isArtPrint
    ? Boolean(size && product.printOptions)
    : capabilities.isTshirt
      ? Boolean(selectedColor?.available)
      : true;
  const canAdd =
    !sold &&
    !editionClosed &&
    (!limitedEdition || editionRemaining > 0) &&
    product.available &&
    hasPurchasableConfiguration &&
    pricing.unitPriceCents > 0 &&
    quantity <= maximum;
  const addConfiguredProduct = () => {
    if (preview || !canAdd) {
      setPurchaseError(
        capabilities.isTshirt && tshirtColors.length && !selectedColor
          ? locale === "tr"
            ? "Bu T-shirt şu anda mevcut değil."
            : "This T-shirt is currently unavailable."
          : locale === "tr"
            ? "Bu ürün bu seçeneklerle sipariş edilemiyor."
            : "This product cannot be ordered with these options.",
      );
      return;
    }
    const printConfiguration =
      capabilities.isArtPrint && size && product.printOptions
        ? {
            sizeId: size.id,
            sizeLabel: formattedSize!.primary,
            sizeSecondaryLabel: formattedSize!.secondary,
            framing,
            basePriceUsdCents: product.priceUsdCents,
            sizeDifferenceUsdCents: sizeAdditional,
            frameDifferenceUsdCents: framing === "framed" ? frameAdditional : 0,
            finalUnitPriceUsdCents: pricing.unitPriceCents,
            lineTotalUsdCents: pricing.lineTotalCents,
          }
        : undefined;
    const result = addItemToCart(
      {
        id: `product-${product.id}`,
        productId: product.id,
        kind: capabilities.isArtPrint ? "print" : "product",
        title: product.name,
        subtitle: capabilities.isArtPrint
          ? `${formattedSize?.primary} · ${framing === "framed" ? "Framed" : "Unframed"}`
          : capabilities.isTshirt && selectedColor
            ? `T-shirt · ${selectedColor.name}`
            : product.printType || "Item",
        imageUrl: selectedColor?.imageUrl || product.imageUrl,
        priceUsdCents: product.priceUsdCents,
        market: "turkiye",
        canonicalCurrency: "TRY",
        canonicalPriceMinor: product.priceUsdCents,
        displayCurrency: "TRY",
        quantity,
        maxQuantity: maximum,
        metadata: limitedEdition
          ? {
              limitedCollectionId: limitedCollection?.id,
              limitedEditionId: limitedEdition.id,
              editionSize: limitedEdition.editionSize,
            }
          : undefined,
        configurationKey: capabilities.isArtPrint
          ? getPrintConfigurationKey(size!.id, framing)
          : selectedColor?.id || "standard",
        selectedSizeId: capabilities.isArtPrint ? size?.id : undefined,
        selectedFinishId: capabilities.isArtPrint ? framing : undefined,
        selectedColor: capabilities.isTshirt ? selectedColor!.id : undefined,
        selectedColorName: capabilities.isTshirt
          ? selectedColor!.name
          : undefined,
        calculatedUnitPriceUsdCents: pricing.unitPriceCents,
        calculatedLineTotalUsdCents: pricing.lineTotalCents,
        printConfiguration,
      },
      maximum,
      "TR",
    );
    if (!result.ok) {
      setPurchaseError(
        result.reason ||
          (locale === "tr"
            ? "Ürün sepete eklenemedi."
            : "The product could not be added."),
      );
      return;
    }
    setPurchaseError("");
    setAdded(true);
    trackAnalytics("local_purchase_selected", {
      metadata: {
        productId: product.id,
        productType: capabilities.productType,
        ...(capabilities.isArtPrint ? { framing } : {}),
        ...(capabilities.isArtPrint && size ? { sizeId: size.id } : {}),
        ...(selectedColor ? { colorId: selectedColor.id } : {}),
        quantity,
      },
    });
    toast({
      title: locale === "tr" ? "Sepete eklendi" : "Added to basket",
      description: product.name,
      duration: 2500,
      className: "border-green/30 bg-[#edf6ed] text-ink",
    });
    window.setTimeout(() => setAdded(false), 1800);
  };
  const regionalGallery = isTürkiye
    ? (product.galleryImagesTurkiye ?? product.galleryImages ?? [])
    : (product.galleryImagesInternational ?? product.galleryImages ?? []);
  const selectedInternationalMedia =
    internationalMedia?.productId === product.id ? internationalMedia : null;
  const waitingForInternationalMedia = Boolean(
    !preview &&
    !isTürkiye &&
    product.fourthwallVariantGroupEnabled &&
    (international.loading || !selectedInternationalMedia),
  );
  const fourthwallImages = selectedInternationalMedia?.images || [];
  const localFormat = framing === "framed" ? "framed" : "poster";
  const localFormats = isTürkiye && capabilities.isArtPrint && product.fourthwallVariantGroupEnabled
    ? product.fourthwallVariants?.filter((option) => option.enabled && option.variantType === localFormat)
    : undefined;
  const linkedFormat = localFormats?.find((option) => option.sizeLabel === size?.label) || localFormats?.[0];
  const localMedia = international.products.find((entry) => entry.id === linkedFormat?.fourthwallProductId);
  const fallbackImages = [
    selectedColor?.imageUrl,
    localMedia?.primaryImage?.url,
    ...(localMedia?.images.map((entry) => entry.url) || []),
    product.imageUrl,
    ...regionalGallery,
  ]
    .filter((src): src is string => Boolean(src))
    .filter((src, index, all) => all.indexOf(src) === index)
    .map((src) => ({
      src,
      highResolutionSrc: src,
      alt: product.altText || product.name,
    }));
  const productImages =
    !isTürkiye && fourthwallImages.length
      ? fourthwallImages.map((image) => ({
          ...image,
          highResolutionSrc: image.src,
        }))
      : fallbackImages;

  return (
    <>
      <section
        className="section-shell print-story-detail"
      >
        <Link href={defaultBack} className="button-link print-story-detail__back">
          {c.backPrints}
        </Link>
        <div className="print-story-detail__layout">
          <div className="print-story-detail__media">
            {waitingForInternationalMedia ? (
              <div
                className="print-story-detail__image-loading"
                role="status"
                aria-label="Loading product images"
              />
            ) : (
              <ProductImageLightbox
                images={productImages}
                framedPreview={
                  !preview &&
                  capabilities.usesArtworkPreview &&
                  framing === "framed" && !localMedia?.primaryImage?.url &&
                  isTürkiye
                }
              />
            )}
          </div>
          <article className="print-story-detail__story">
            <p className="eyebrow">
              {capabilities.isArtPrint
                  ? c.eyebrow
                  : locale === "tr"
                    ? "AIDA'NIN STÜDYO ÜRÜNÜ"
                    : "AIDA'S STUDIO GOODS"}
            </p>
            <h1>{product.name}</h1>
            {!preview && shortDescription && (
              <p className="print-story-detail__intro">{shortDescription}</p>
            )}
            {!preview && limitedEdition && (
              <aside className="limited-edition-context">
                <p className="eyebrow">LIMITED EDITION</p>
                <h2>Edition of {limitedEdition.editionSize}</h2>
                <p>
                  {editionClosed
                    ? "Edition closed"
                    : editionRemaining
                      ? "Available during this limited release"
                      : "Sold out"}
                </p>
                <p>
                  Digitally signed by Aida. Your unique edition number is
                  assigned after purchase and recorded as part of this limited
                  release.
                </p>
                {editionDeadline && !editionClosed && (
                  <small>
                    Available until{" "}
                    {new Intl.DateTimeFormat(locale, {
                      day: "numeric",
                      month: "long",
                      year: "numeric",
                    }).format(new Date(editionDeadline))}
                  </small>
                )}
              </aside>
            )}
            {preview ? (drop && <ProductDropSignup key={drop.id} drop={drop} now={releases.now} productId={product.id} locale={locale}
                country={destination?.countryCode} />) : <div className="print-story-detail__purchase-intro">
              <p className="eyebrow">
                {capabilities.isArtPrint
                  ? c.printInfo
                  : locale === "tr"
                    ? "ÜRÜN BİLGİLERİ"
                    : "PRODUCT INFORMATION"}
              </p>
              <DestinationControl compact />
              {sold && !drop ? (
                <p>
                  <strong>{c.unavailable}</strong>
                </p>
              ) : !destination ? (
                <button
                  type="button"
                  className="button-primary product-detail__cta"
                  onClick={() =>
                    openDestination((next) => {
                      if (!drop && next.countryCode !== "TR" && internationalHref)
                        window.location.assign(internationalHref);
                    })
                  }
                >
                  {c.buy}
                </button>
              ) : isTürkiye ? (
                <div className="print-detail-purchase">
                  {capabilities.isArtPrint &&
                    (availableSizes.length > 1 ? (
                      <fieldset>
                        <legend className="eyebrow">
                          {locale === "tr" ? "BOYUT" : "SIZE"}
                        </legend>
                        <div className="mt-3 grid gap-2">
                          {availableSizes.map((option) => {
                            const label = formatPrintSize(option);
                            const selectedSize = option.id === size?.id;
                            const optionSale = calculateProductSale(
                              product.priceUsdCents,
                              product.sale,
                            );
                            const optionPrice =
                              optionSale.finalPriceMinor +
                              option.additionalPriceUsdCents;
                            return (
                              <label
                                key={option.id}
                                className={`flex min-h-14 cursor-pointer items-center gap-3 border p-3 transition-colors focus-within:ring-2 focus-within:ring-coral ${selectedSize ? "border-green bg-green/5" : "border-ink/15"}`}
                              >
                                <input
                                  type="radio"
                                  name="detail-print-size"
                                  checked={selectedSize}
                                  onChange={() => setSizeId(option.id)}
                                />
                                <span className="min-w-0 flex-1">
                                  <strong className="block">
                                    {label.primary}
                                  </strong>
                                  {label.secondary && (
                                    <span className="mt-1 block text-xs text-ink/50">
                                      {label.secondary}
                                    </span>
                                  )}
                                </span>
                                <Money
                                  baseAmountUsdCents={optionPrice}
                                  canonicalCurrency="TRY"
                                  className="text-sm font-semibold"
                                />
                              </label>
                            );
                          })}
                        </div>
                      </fieldset>
                    ) : formattedSize ? (
                      <div>
                        <p className="eyebrow">
                          {locale === "tr" ? "BOYUT" : "SIZE"}
                        </p>
                        <p className="mt-2 font-semibold">
                          {formattedSize.primary}
                        </p>
                        {formattedSize.secondary && (
                          <p className="mt-1 text-sm text-ink/50">
                            {formattedSize.secondary}
                          </p>
                        )}
                      </div>
                    ) : (
                      <p
                        role="alert"
                        className="mt-3 text-sm font-semibold text-coral"
                      >
                        {locale === "tr"
                          ? "Şu anda kullanılabilir baskı boyutu yok."
                          : "No print size is currently available."}
                      </p>
                    ))}

                  {capabilities.isTshirt && tshirtColors.length > 0 && (
                    <fieldset>
                      <legend className="eyebrow">
                        {locale === "tr" ? "RENK" : "COLOR"}
                      </legend>
                      <div className="mt-3 flex flex-wrap gap-3">
                        {tshirtColors.map((color) => {
                          const selected = color.id === selectedColor?.id;
                          return (
                            <button
                              key={color.id}
                              type="button"
                              disabled={!color.available}
                              aria-disabled={!color.available}
                              aria-pressed={selected}
                              onClick={() => setColorId(color.id)}
                              className={`relative flex min-h-12 items-center gap-2 border px-3 text-sm transition-colors ${selected ? "border-green bg-green/5 ring-1 ring-green" : "border-ink/15"} ${color.available ? "cursor-pointer" : "cursor-not-allowed opacity-40"}`}
                            >
                              <span
                                className="relative h-5 w-5 shrink-0 rounded-full border border-ink/25"
                                style={{ backgroundColor: color.hex }}
                                aria-hidden="true"
                              >
                                {!color.available && (
                                  <span className="absolute left-[-2px] top-1/2 h-px w-6 -rotate-45 bg-ink" />
                                )}
                              </span>
                              <span>{color.name}</span>
                              {selected && (
                                <Check size={14} aria-hidden="true" />
                              )}
                              <span className="sr-only">
                                {color.available ? "Available" : "Unavailable"}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </fieldset>
                  )}

                  {capabilities.isTshirt &&
                    tshirtColors.length > 0 &&
                    !selectedColor && (
                      <p
                        role="alert"
                        className="mt-4 text-sm font-semibold text-coral"
                      >
                        {locale === "tr"
                          ? "Bu T-shirt şu anda mevcut değil."
                          : "This T-shirt is currently unavailable."}
                      </p>
                    )}

                  {(capabilities.isArtPrint ? Boolean(size) : true) && (
                    <section className="mt-6 border-t border-ink/10 pt-6">
                      <p className="eyebrow">
                        {locale === "tr" ? "FİYAT" : "PRICE"}
                      </p>
                      {baseSale.status === "active" ? (
                        <div className="mt-2">
                          <Money
                            baseAmountUsdCents={originalPrintUnit}
                            canonicalCurrency="TRY"
                            className="block text-sm text-ink/45 line-through"
                          />
                          <Money
                            baseAmountUsdCents={discountedPrintUnit}
                            canonicalCurrency="TRY"
                            className="mt-1 block font-sans text-3xl font-bold text-green"
                          />
                          <p className="mt-1 text-sm font-semibold text-coral">
                            {baseSale.percentage}%{" "}
                            {locale === "tr" ? "indirim" : "off"} ·{" "}
                            {locale === "tr" ? "Tasarruf" : "Save"}{" "}
                            <Money
                              baseAmountUsdCents={baseSale.discountAmountMinor}
                              canonicalCurrency="TRY"
                            />
                          </p>
                        </div>
                      ) : (
                        <Money
                          baseAmountUsdCents={discountedPrintUnit}
                          canonicalCurrency="TRY"
                          className="mt-2 block font-sans text-3xl font-bold"
                        />
                      )}
                    </section>
                  )}

                  {capabilities.supportsFraming &&
                    size &&
                    product.printOptions?.framing.unframedAvailable &&
                    product.printOptions.framing.framedAvailable && (
                      <fieldset className="mt-6 border-t border-ink/10 pt-6">
                        <legend className="eyebrow">
                          {locale === "tr" ? "ÇERÇEVE" : "FRAMING"}
                        </legend>
                        <label
                          className={`mt-3 flex min-h-16 cursor-pointer items-center gap-3 border p-4 transition-colors focus-within:ring-2 focus-within:ring-coral ${framing === "framed" ? "border-green bg-green/5" : "border-ink/15"}`}
                        >
                          <input
                            type="checkbox"
                            className="sr-only"
                            checked={framing === "framed"}
                            onChange={(event) =>
                              setFraming(
                                event.target.checked ? "framed" : "unframed",
                              )
                            }
                            aria-describedby="detail-frame-description"
                          />
                          <span
                            className={`grid h-6 w-6 shrink-0 place-items-center border ${framing === "framed" ? "border-green bg-green text-paper" : "border-ink/30"}`}
                            aria-hidden="true"
                          >
                            {framing === "framed" && <Check size={15} />}
                          </span>
                          <span className="min-w-0 flex-1">
                            <strong className="block">
                              {locale === "tr"
                                ? "Siyah çerçeve ekle"
                                : "Add a black frame"}
                            </strong>
                            <span
                              id="detail-frame-description"
                              className="mt-1 block text-xs text-ink/50"
                            >
                              {locale === "tr"
                                ? "Teslimattan önce siyah çerçeveyle hazırlanır."
                                : "Prepared in a black frame before delivery."}
                            </span>
                          </span>
                          <strong className="shrink-0 text-sm">
                            +
                            <Money
                              baseAmountUsdCents={frameAdditional}
                              canonicalCurrency="TRY"
                            />
                          </strong>
                        </label>
                      </fieldset>
                    )}

                  {drop ? (
                    <Money baseAmountUsdCents={pricing.unitPriceCents} canonicalCurrency="TRY" />
                  ) : <>
                  <section className="mt-6 border-t border-ink/10 pt-6">
                    <p className="eyebrow">
                      {locale === "tr" ? "ADET" : "QUANTITY"}
                    </p>
                    <div className="mt-3 inline-flex items-center border border-ink/15">
                      <button
                        type="button"
                        className="grid h-11 w-11 place-items-center disabled:opacity-30"
                        disabled={quantity <= 1}
                        onClick={() =>
                          setQuantity((value) => Math.max(1, value - 1))
                        }
                        aria-label={
                          locale === "tr" ? "Adedi azalt" : "Decrease quantity"
                        }
                      >
                        <Minus size={16} />
                      </button>
                      <span
                        className="grid h-11 min-w-12 place-items-center border-x border-ink/15 font-semibold"
                        aria-live="polite"
                      >
                        {quantity}
                      </span>
                      <button
                        type="button"
                        className="grid h-11 w-11 place-items-center disabled:opacity-30"
                        disabled={quantity >= maximum}
                        onClick={() =>
                          setQuantity((value) => Math.min(maximum, value + 1))
                        }
                        aria-label={
                          locale === "tr" ? "Adedi artır" : "Increase quantity"
                        }
                      >
                        <Plus size={16} />
                      </button>
                    </div>
                  </section>

                  <section
                    className="mt-6 border-t border-ink/10 pt-6"
                    aria-live="polite"
                  >
                    <p className="eyebrow">
                      {locale === "tr" ? "SİPARİŞ ÖZETİ" : "ORDER SUMMARY"}
                    </p>
                    <div className="mt-4 space-y-2 text-sm">
                      {capabilities.isTshirt && selectedColor && (
                        <p className="text-ink/60">
                          {locale === "tr" ? "Renk" : "Color"}:{" "}
                          {selectedColor.name}
                        </p>
                      )}
                      <p className="flex justify-between gap-4">
                        <span>
                          {capabilities.isArtPrint
                            ? locale === "tr"
                              ? "Baskı"
                              : "Print"
                            : locale === "tr"
                              ? "Ürün"
                              : "Item"}
                        </span>
                        <Money
                          baseAmountUsdCents={discountedPrintUnit * quantity}
                          canonicalCurrency="TRY"
                        />
                      </p>
                      {capabilities.supportsFraming && framing === "framed" && (
                        <p className="flex justify-between gap-4">
                          <span>
                            {locale === "tr" ? "Siyah çerçeve" : "Black frame"}
                          </span>
                          <span>
                            +
                            <Money
                              baseAmountUsdCents={frameAdditional * quantity}
                              canonicalCurrency="TRY"
                            />
                          </span>
                        </p>
                      )}
                      <p className="flex justify-between gap-4">
                        <span>{locale === "tr" ? "Kargo" : "Shipping"}</span>
                        {shippingSavings ? (
                          <span className="flex items-baseline gap-2">
                            <Money
                              baseAmountUsdCents={TURKIYE_FLAT_SHIPPING_MINOR}
                              canonicalCurrency="TRY"
                              className="text-ink/45 line-through"
                            />
                            <strong className="text-green">
                              {locale === "tr" ? "ÜCRETSİZ" : "FREE"}
                            </strong>
                          </span>
                        ) : (
                          <Money
                            baseAmountUsdCents={shipping}
                            canonicalCurrency="TRY"
                          />
                        )}
                      </p>
                    </div>
                    <div className="mt-4 flex items-end justify-between border-t border-ink/15 pt-4">
                      <strong>{locale === "tr" ? "TOPLAM" : "TOTAL"}</strong>
                      <Money
                        baseAmountUsdCents={orderTotal}
                        canonicalCurrency="TRY"
                        className="font-sans text-2xl font-bold"
                      />
                    </div>
                    {totalSavings > 0 && (
                      <div className="mt-4 border-l-2 border-green pl-3 text-green">
                        <strong>
                          {locale === "tr" ? "Tasarrufunuz" : "You save"}{" "}
                          <Money
                            baseAmountUsdCents={totalSavings}
                            canonicalCurrency="TRY"
                          />
                        </strong>
                        <p className="mt-1 text-xs text-ink/55">
                          {[
                            productSavings
                              ? `${locale === "tr" ? "Ürün indirimi" : "Product discount"} ${(productSavings / 100).toLocaleString(locale === "tr" ? "tr-TR" : "en-US")} TL`
                              : "",
                            shippingSavings
                              ? `${locale === "tr" ? "Kargo" : "Delivery"} 50 TL`
                              : "",
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </p>
                      </div>
                    )}
                  </section>

                  <button
                    type="button"
                    className={`button-primary mt-6 w-full ${added ? "!bg-green !text-paper" : ""}`}
                    disabled={!canAdd || added}
                    onClick={addConfiguredProduct}
                  >
                    {added ? (
                      <>
                        <Check size={17} />
                        {locale === "tr" ? "Sepete eklendi" : "Added to basket"}
                      </>
                    ) : locale === "tr" ? (
                      "Sepete ekle"
                    ) : (
                      "Add to basket"
                    )}
                  </button>
                  {purchaseError && (
                    <p
                      role="alert"
                      className="mt-3 text-sm font-semibold text-coral"
                    >
                      {purchaseError}
                    </p>
                  )}
                  <p className="mt-4 flex items-center gap-2 text-sm text-ink/60">
                    <PackageCheck size={17} />
                    {locale === "tr"
                      ? "Türkiye teslimatı otomatik hesaplanır."
                      : "Türkiye delivery is calculated automatically."}
                  </p>
                  </>}
                </div>
              ) : international.loading ? (
                <p>
                  {locale === "tr"
                    ? "Uluslararası mağaza yükleniyor…"
                    : "Loading international shop…"}
                </p>
              ) : internationalAvailable ||
                product.fourthwallVariantGroupEnabled ? (
                <InternationalFormatSelector
                  product={product}
                  catalogue={international.products}
                  shopUrl={international.shopUrl}
                  countryCode={destination.countryCode}
                  locale={locale}
                  purchaseLocked={Boolean(drop)}
                  maxQuantity={limitedEdition ? 1 : 99}
                  limitedEditionSlug={limitedEdition?.slug}
                  onMediaChange={(media) =>
                    setInternationalMedia({ ...media, productId: product.id })
                  }
                />
              ) : (
                <>
                  <h2>{c.coming}</h2>
                  <p>{c.comingBody}</p>
                  <Link href="/newsletter" className="button-link">
                    {locale === "tr" ? "Bültene katıl" : "Join the Newsletter"}{" "}
                    →
                  </Link>
                </>
              )}
            </div>}
            {!preview && fullDescription && fullDescription !== shortDescription && (
              <div className="print-story-detail__full">
                <h2>{c.short}</h2>
                <p>{fullDescription}</p>
              </div>
            )}
          </article>
        </div>
      </section>
      <RelatedProducts currentProduct={product} />
    </>
  );
}
