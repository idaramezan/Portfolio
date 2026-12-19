import type { ReactNode } from "react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import MobilePurchaseBar from "@/components/MobilePurchaseBar";
import { Check, Minus, Plus } from "lucide-react";
import type { InternationalProduct } from "@/lib/fourthwall";
import {
  addFourthwallCartItem,
} from "@/lib/fourthwall-cart";
import {
  getDefaultFourthwallFormat,
  getDefaultOptionForFormat,
  getFourthwallFormats,
  getFourthwallVariants,
  getPurchasableFourthwallOptions,
  getOptionsForFormat,
} from "@/lib/fourthwall-variants";
import type { ManagedProduct } from "@/lib/store";
import { trackAnalytics } from "@/lib/analytics";
import { useToast } from "@/hooks/use-toast";

const words = {
  en: {
    format: "Choose format",
    size: "Choose size",
    from: "From",
    quantity: "QUANTITY",
    poster: "Print only",
    framed: "Ready to hang",
    unavailable: "Unavailable",
    add: "ADD TO BASKET",
    adding: "ADDING…",
    added: "ADDED TO BASKET",
    error: "Couldn't add this piece to your basket. Please try again.",
  },
  tr: {
    format: "Format seç",
    size: "Boyut seç",
    from: "Başlangıç:",
    quantity: "ADET",
    poster: "Yalnızca baskı",
    framed: "Çerçeveli, hazır",
    unavailable: "Mevcut değil",
    add: "SEPETE EKLE",
    adding: "EKLENİYOR…",
    added: "SEPETE EKLENDİ",
    error: "Bu ürün sepete eklenemedi. Lütfen tekrar dene.",
  },
} as const;

export type SelectedFourthwallMedia = {
  price?: string;
  format?: string;
  optionId: string;
  images: Array<{ src: string; alt: string }>;
};

function getFourthwallDisplayImages(
  selected: ReturnType<typeof getDefaultOptionForFormat>,
  artworkName: string,
) {
  if (!selected?.product) return [];
  const candidates = [
    ...(selected.product.primaryImage ? [selected.product.primaryImage] : []),
    ...selected.product.images,
  ];
  return candidates
    .filter(
      (image, index, all) =>
        Boolean(image?.url) &&
        all.findIndex((candidate) => candidate.url === image.url) === index,
    )
    .map((image) => ({
      src: image.url,
      alt:
        image.alt ||
        `${artworkName} ${selected.label} ${selected.sizeLabel || ""}`.trim(),
    }));
}

export default function InternationalFormatSelector({
  product,
  catalogue,
  shopUrl,
  countryCode,
  locale,
  onMediaChange,
  originalOption,
  purchaseLocked = false,
  availabilityUnknown = false,
  maxQuantity = 99,
}: {
  product: ManagedProduct;
  originalOption?: ReactNode;
  availabilityUnknown?: boolean;
  catalogue: InternationalProduct[];
  shopUrl: string | null;
  countryCode: string;
  locale: "en" | "tr";
  onMediaChange?: (media: SelectedFourthwallMedia) => void;
  purchaseLocked?: boolean;
  maxQuantity?: number;
}) {
  const text = words[locale];
  const { toast } = useToast();
  const options = useMemo(
    () => getFourthwallVariants(product, catalogue, shopUrl),
    [product, catalogue, shopUrl],
  );
  const formats = getFourthwallFormats(options);
  const availableFormats = formats.filter((item) =>
    Boolean(getDefaultOptionForFormat(options, item)),
  );
  const requested = new URLSearchParams(window.location.search).get("format");
  const initialFormat = getDefaultFourthwallFormat(options, requested || product.fourthwallDefaultFormat);
  const [format, setFormat] = useState(initialFormat || "");
  const initial = getDefaultOptionForFormat(options, initialFormat || "");
  const [selectedId, setSelectedId] = useState(initial?.id || "");
  const [variantId, setVariantId] = useState("");
  const [needsSize, setNeedsSize] = useState(false);
  const [sizeNotice, setSizeNotice] = useState("");
  const [quantity, setQuantity] = useState(1);
  const purchaseButton = useRef<HTMLButtonElement>(null);
  const [busy, setBusy] = useState(false);
  const [added, setAdded] = useState(false);
  const [error, setError] = useState("");
  const formatOptions = getOptionsForFormat(options, format);
  const selected =
    formatOptions.find(
      (option) =>
        option.id === selectedId &&
        option.available &&
        option.product?.available,
    ) || getDefaultOptionForFormat(options, format);
  const sizesFor = (formatName: string) => getOptionsForFormat(options, formatName).flatMap((option) => {
    const variants = option.product?.variants.slice().sort((a, b) => Number(b.available) - Number(a.available)) || [];
    const labeled = variants.filter((variant) => variant.attributes?.size?.name?.trim());
    if (new Set(labeled.map((variant) => variant.attributes?.size?.name?.trim())).size > 1)
      return labeled.map((variant) => ({ option, variant, label: variant.attributes!.size!.name.trim() }));
    const label = option.sizeLabel?.trim() || labeled[0]?.attributes?.size?.name?.trim();
    return label && variants[0] ? [{ option, variant: labeled[0] || variants[0], label }] : [];
  }).filter((choice, index, choices) =>
    choices.findIndex((entry) => entry.label === choice.label) === index,
  );
  const sizeOptions = sizesFor(format);
  const showSizes = sizeOptions.length > 1;
  const currentSize = needsSize ? undefined : showSizes
    ? sizeOptions.find((choice) => choice.option.id === selected?.id && choice.variant.id === variantId)
      || sizeOptions.find((choice) => choice.option.id === selected?.id)
      || sizeOptions.find(({ option, variant }) => option.available && variant.available)
    : sizeOptions.find((choice) => choice.option.id === selected?.id);
  const activeOption = currentSize?.option || selected;
  const activeVariant = needsSize ? undefined : currentSize?.variant || activeOption?.product?.variants.find((variant) => variant.available);
  const soldOut = locale === "tr" ? "Tükendi" : "Sold out";

  useEffect(() => {
    if (!availableFormats.includes(format))
      setFormat(availableFormats[0] || formats[0] || "");
  }, [options, format]);
  useLayoutEffect(() => {
    if (selected && selected.id !== selectedId) setSelectedId(selected.id);
    onMediaChange?.({
      price: activeVariant?.price.formatted,
      format: activeOption?.variantType,
      optionId: activeOption?.id || "",
      images: getFourthwallDisplayImages(activeOption, product.name),
    });
  }, [selected?.id, activeOption?.id, activeOption?.product, activeVariant?.price.formatted]);

  const chooseFormat = (nextFormat: string) => {
    if (nextFormat === format) return;
    const next = getDefaultOptionForFormat(options, nextFormat);
    const candidates = sizesFor(nextFormat).filter(({ option, variant }) => option.available && variant.available);
    const previousLabel = currentSize?.label || activeOption?.sizeLabel || activeVariant?.attributes?.size?.name;
    const dimensions = (label?: string) => label?.toLowerCase().replace(/\s+/g, "").replaceAll("×", "x").replace(/inches|inch|"/g, "in").match(/^\d+(?:\.\d+)?x\d+(?:\.\d+)?(?:cm|in|mm)$/)?.[0];
    const previousDimensions = dimensions(previousLabel);
    const matching = previousDimensions && candidates.find((choice) => dimensions(choice.label) === previousDimensions);
    const choice = matching || (candidates.length === 1 ? candidates[0] : undefined);
    const requireSize = !choice && candidates.length > 1;
    setNeedsSize(requireSize);
    setSizeNotice(requireSize
      ? locale === "tr" ? "Bu formatta önceki boyut mevcut değil. Başka bir boyut seçin." : "Your selected size is not available in this format. Please choose another size."
      : previousLabel && choice && !matching
        ? locale === "tr" ? "Boyut değişti. Sipariş vermeden önce yeni boyutu kontrol edin." : "The size changed. Please check the new dimensions before ordering."
        : "");
    setFormat(nextFormat);
    setSelectedId(choice?.option.id || next?.id || "");
    setVariantId(choice?.variant.id || "");
    setQuantity(1);
    setError("");
  };
  const add = async () => {
    const selected = activeOption;
    const fourthwallVariant = activeVariant;
    if (availabilityUnknown || purchaseLocked || !selected?.product || !fourthwallVariant?.available || busy || !selected.available)
      return;
    setBusy(true);
    setError("");
    try {
      await addFourthwallCartItem({
        id: `fourthwall-${selected.product.id}-${fourthwallVariant.id}`,
        variantId: fourthwallVariant.id,
        productId: selected.product.id,
        title: product.name,
        format: selected.label,
        variantName: currentSize?.label || selected.sizeLabel || fourthwallVariant.attributes?.size?.name || "",
        imageUrl: selected.product.primaryImage?.url,
        quantity,
        unitAmountMinor: Math.round(fourthwallVariant.price.amount * 100),
        currency: fourthwallVariant.price.currency,
      });
      setAdded(true);
      toast({
        title: text.added,
        description: `${product.name} · ${selected.label} · ${selected.sizeLabel}`,
        duration: 2500,
        className: "border-green/30 bg-[#edf6ed] text-ink",
      });
      trackAnalytics("add_to_basket", {
        entityId: product.id,
        entityName: product.name,
        metadata: {
          productType: "fourthwall",
          format,
          size: selected.sizeLabel || "",
          fourthwallProductId: selected.product.id,
          variantId: fourthwallVariant.id,
          quantity,
          country: countryCode,
        },
      });
      window.setTimeout(() => setAdded(false), 1800);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : text.error);
    } finally {
      setBusy(false);
    }
  };
  if (!formats.length) return null;
  return (
    <div className="international-formats">
      <fieldset>
        <legend>{text.format}</legend>
        <div className="international-formats__cards" role="radiogroup">
          {formats.map((item) => {
            const formatItems = getOptionsForFormat(options, item);
            const prices = getPurchasableFourthwallOptions(formatItems)
              .flatMap((option) => option.product?.variants.filter((variant) => variant.available).map((variant) => variant.price) || [])
              .sort((first, second) => first.amount - second.amount);
            const lowest = prices[0];
            const available = Boolean(lowest);
            const varies = prices.some((price) => price.amount !== lowest?.amount || price.currency !== lowest?.currency);
            return (
              <button
                key={item}
                type="button"
                role="radio"
                aria-checked={item === format}
                disabled={!available}
                onClick={() => chooseFormat(item)}
              >
                <span
                  className="international-formats__radio"
                  aria-hidden="true"
                >
                </span>
                <span>
                  <strong>{item === "poster" ? "Poster" : item === "framed" ? (locale === "tr" ? "Çerçeveli" : "Framed") : formatItems[0]?.label || item}</strong>
                  <small>{item === "framed" ? text.framed : text.poster}</small>
                </span>
                <b>
                  {lowest
                    ? `${varies ? text.from + " " : ""}${lowest.formatted}`
                    : formatItems.some(({ product }) => product?.variants.some((variant) => variant.availabilityKnown === false)) ? text.unavailable : soldOut}
                </b>
              </button>
            );
          })}
        </div>
        {originalOption}
      </fieldset>
      {showSizes && <fieldset className="international-formats__sizes">
        <legend>{text.size}</legend>
        <div>
          {sizeOptions.map(({ option, variant, label }) => {
            const checked = currentSize?.variant.id === variant.id && currentSize?.option.id === option.id;
            return (
              <button
                key={`${option.id}-${variant.id}`}
                type="button"
                aria-pressed={checked}
                disabled={!variant.available || !option.available}
                onClick={() => {
                  setSelectedId(option.id);
                  setVariantId(variant.id);
                  setNeedsSize(false);
                  setSizeNotice("");
                  setQuantity(1);
                  setError("");
                }}
              >
                <span>
                  {checked && <Check size={13} />}
                  {label}
                </span>
                <small>
                  {variant.available && option.available ? variant.price.formatted : soldOut}
                </small>
              </button>
            );
          })}
        </div>
      </fieldset>}
      {availabilityUnknown && <p role="status">{locale === "tr" ? "Stok durumu doğrulanamadı. Lütfen tekrar deneyin." : "We couldn’t confirm availability right now. Please try again."}</p>}
      {sizeNotice && <p role="status" className="mt-2 text-sm">{sizeNotice}</p>}
      {!showSizes && activeVariant && (currentSize?.label || activeOption?.sizeLabel || activeVariant.attributes?.size?.name) &&
        <p className="mt-2 text-sm">{locale === "tr" ? "Boyut:" : "Size:"} {currentSize?.label || activeOption?.sizeLabel || activeVariant.attributes?.size?.name}</p>}
      {activeVariant && (
        <>
          {!onMediaChange && <strong className="international-formats__price">
            {activeVariant.price.formatted}
          </strong>}
          {!purchaseLocked && <>
          <div className="international-formats__quantity">
            <span>{text.quantity}</span>
            <div>
              <button
                type="button"
                disabled={quantity <= 1 || busy}
                onClick={() => setQuantity((v) => Math.max(1, v - 1))}
                aria-label="Decrease quantity"
              >
                <Minus size={15} />
              </button>
              <strong aria-live="polite">{quantity}</strong>
              <button
                type="button"
                disabled={quantity >= maxQuantity || busy}
                onClick={() => setQuantity((v) => Math.min(maxQuantity, v + 1))}
                aria-label="Increase quantity"
              >
                <Plus size={15} />
              </button>
            </div>
          </div>
          <button
            type="button"
            className="button-primary product-detail__cta"
            ref={purchaseButton}
            disabled={busy || added || !activeVariant.available || availabilityUnknown}
            onClick={() => void add()}
          >
            {added ? (
              <>
                <Check size={17} />
                {text.added}
              </>
            ) : busy ? (
              text.adding
            ) : (
              text.add
            )}
          </button>
          <MobilePurchaseBar button={purchaseButton} disabled={busy || added || !activeVariant.available || availabilityUnknown}
            price={activeVariant.price.formatted} label={text.add} onAdd={() => void add()} />
          </>}
        </>
      )}
      {!activeVariant && !needsSize && (
        <p className="international-formats__unavailable">{text.unavailable}</p>
      )}
      {error && (
        <p role="alert" className="international-formats__error">
          {error}
        </p>
      )}
    </div>
  );
}
