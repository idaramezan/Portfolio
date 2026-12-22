import { Button } from "@/components/ui/button";
import FourthwallAvailabilityControl, { stageAvailability, type AvailabilityEdits, saveAvailability } from "@/components/admin/FourthwallAvailabilityControl";
import { AdminThumbnail } from "@/components/admin/AdminThumbnail";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "wouter";
import {
  ArrowDown,
  ArrowUp,
  Copy,
  ImagePlus,
  Save,
  Trash2,
} from "lucide-react";
import AdminLayout from "@/components/admin/AdminLayout";
import SaleEditor from "@/components/admin/SaleEditor";
import { fourthwallAdminLabel, fourthwallAdminType, newLocalPrintOptions } from "@/lib/fourthwall-admin";
import { useInternationalProducts } from "@/hooks/use-international";
import {
  saveShopSettingsAndWait,
  type ManagedProduct,
  type ProductFourthwallVariant,
  type StudioMailPackage,
} from "@/lib/store";
import { DEFAULT_MYSTERY_MAIL_EMPTY_STATE } from "@/lib/store";
import {
  isPermanentProductImage,
  productRepository,
} from "@/lib/productRepository";
import {
  normalizeOriginalStatus,
  normalizeProductStatus,
  type OriginalStatus,
} from "@/lib/product-status";
import {
  ACEO_DEFAULT_PRICE_MINOR,
  ACEO_DIMENSION,
  calculatePrintPrice,
  centsToUsd,
  formatPrintSize,
  normalizePrintSizes,
  normalizePrintOptions,
  normalizeTshirtColors,
  usdToCents,
  validatePrintOptions,
  isAceoProduct,
} from "@/lib/turkiye-products";
import {
  ARTWORK_SURFACE_LABELS,
  normalizeArtworkSurface,
  type ArtworkSurface,
} from "@/lib/artwork-surface";
import FourthwallProductConnection from "@/components/admin/FourthwallProductConnection";
const field = "mt-2 h-11 w-full border border-ink/15 bg-paper px-3 text-sm";
const area = "mt-2 min-h-28 w-full border border-ink/15 bg-paper p-3 text-sm";
const slugify = (x: string) =>
  x
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
const formatTry = (cents: number) => `${centsToUsd(cents)} TL`;
export default function ProductEditor({
  kind,
}: {
  kind: "originals" | "prints" | "studio-mail";
}) {
  const [location, navigate] = useLocation();
  const id = location.split("/").pop() || "new";
  const isNew = id === "new",
    isMail = kind === "studio-mail";
  const [settings, setSettings] = useState(productRepository.getSettings);
  const fourthwall = useInternationalProducts();
  const [catalogSearch, setCatalogSearch] = useState("");
  const [relatedSearch, setRelatedSearch] = useState("");
  const [relatedOnly, setRelatedOnly] = useState(false);
  const existing: any = isNew ? null : productRepository.getById(kind, id);
  const uniqueId = () =>
    `${isMail ? "mail" : kind.slice(0, -1)}-${crypto.randomUUID()}`;
  const blank: any = isMail
    ? {
        id: uniqueId(),
        slug: "",
        title: "",
        titleTr: "",
        theme: "",
        shortDescription: "",
        shortDescriptionTr: "",
        fullDescription: "",
        contents: [],
        priceUsdCents: 0,
        priceCurrency: "TRY",
        priceMinor: 0,
        inventory: 0,
        lowStockThreshold: 4,
        showExactInventory: true,
        status: "draft",
        featured: false,
        displayOrder: settings.studioMailPackages.length + 1,
        shippingCountries: ["TR"],
        shippingNote: "Delivery within Türkiye only",
        expiresAt: "",
        timezone: "Europe/Istanbul",
        maximumQuantity: 2,
        includesExclusivePrint: true,
        includesStickers: true,
        mysteryItemsNote: "Other mystery studio items",
      }
    : {
        id: uniqueId(),
        kind: kind === "prints" ? "print" : "original",
        name: "",
        description: "",
        imageUrl: "",
        priceUsdCents: 0,
        priceCurrency: kind === "originals" ? "USD" : "TRY",
        priceMinor: 0,
        available: false,
        maxPerUser: kind === "prints" ? 5 : 1,
        inventory: kind === "prints" ? 10 : undefined,
        dimension: "",
        artworkSurface: kind === "originals" ? "paper" : undefined,
        status: "draft",
        featured: false,
        slug: "",
        updatedAt: new Date().toISOString(),
        createdAt: new Date().toISOString(),
        availableInTurkiye: true,
        availableInternationally: kind === "originals",
        category: kind === "prints" ? "print" : undefined,
        galleryImages: [],
        galleryImagesTurkiye: [],
        galleryImagesInternational: [],
        displayOrder: settings.printProducts.length + 1,
        freeShippingInTurkiye: false,
        printOptions:
          kind === "prints"
            ? newLocalPrintOptions()
            : undefined,
      };
  const [draft, setDraft] = useState<any>(() => {
    const initialDraft = structuredClone(existing || blank);

    // Older catalog records can contain both the former and current field
    // names. Canonicalize them once so a controlled input never displays one
    // property while writing to another.
    if (isMail) {
      initialDraft.title = initialDraft.title ?? initialDraft.name ?? "";
      initialDraft.shortDescription =
        initialDraft.shortDescription ?? initialDraft.description ?? "";
    } else {
      initialDraft.name = initialDraft.name ?? initialDraft.title ?? "";
      initialDraft.description =
        initialDraft.description ?? initialDraft.shortDescription ?? "";
      const legacyGallery = initialDraft.galleryImages || [];
      initialDraft.galleryImagesTurkiye =
        initialDraft.galleryImagesTurkiye ?? legacyGallery;
      initialDraft.galleryImagesInternational =
        initialDraft.galleryImagesInternational ?? legacyGallery;
      initialDraft.galleryImages = [];
      if (kind === "originals") {
        initialDraft.artworkSurface = normalizeArtworkSurface(
          initialDraft.artworkSurface,
        );
      }
    }

    if (initialDraft.category === "print" && initialDraft.printOptions?.sizes) {
      initialDraft.printOptions.sizes = normalizePrintSizes(
        initialDraft.printOptions.sizes,
      );
    }
    return initialDraft;
  });
  const [dirty, setDirty] = useState(false);
  const [availabilityEdits, setAvailabilityEdits] = useState<AvailabilityEdits>({});
  const [originalEdits, setOriginalEdits] = useState<Partial<ManagedProduct>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [pendingImage, setPendingImage] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState("");
  const [galleryUploading, setGalleryUploading] = useState(false);
  const titleRef = useRef<HTMLInputElement>(null);
  const newSizeRef = useRef<HTMLInputElement>(null);
  const savingRef = useRef(false);
  const editVersionRef = useRef(0);
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (dirty) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  useEffect(
    () => () => {
      if (imagePreview) URL.revokeObjectURL(imagePreview);
    },
    [imagePreview],
  );
  const update = (patch: any) => {
    editVersionRef.current += 1;
    setDraft((x: any) => ({ ...x, ...patch }));
    setDirty(true);
  };
  const updateMysteryMailSettings = (patch: any) => {
    const next = {
      ...settings,
      mysteryMail: {
        ...settings.mysteryMail,
        ...patch,
        emptyState: {
          ...DEFAULT_MYSTERY_MAIL_EMPTY_STATE,
          ...settings.mysteryMail.emptyState,
          ...(patch.emptyState || {}),
        },
      },
    };
    setSettings(next);
    productRepository.replaceSettings(next);
  };
  const setStorefrontMode = (mode: "active-edition" | "not-available-yet") => {
    if (
      mode === "not-available-yet" &&
      settings.mysteryMail.storefrontMode === "active-edition" &&
      !window.confirm(
        "This will close the current public Mystery Mail edition and replace it with the no-edition state. Existing basket items will become unavailable.",
      )
    )
      return;
    updateMysteryMailSettings({ storefrontMode: mode });
  };
  const validate = (publish: boolean) => {
    const publishing =
      publish ||
      normalizeProductStatus(draft.status, draft.available) === "published";
    const next: Record<string, string> = {};
    if (kind === "prints" && isNew && !draft.fourthwallProductId)
      next.fourthwall = "Select a Fourthwall product first.";
    if (
      kind === "prints" &&
      isNew &&
      draft.fourthwallProductId &&
      productRepository.getSettings().printProducts.some(
        (product) =>
          product.fourthwallProductId === draft.fourthwallProductId ||
          product.fourthwallVariants?.some(
            (variant) => variant.fourthwallProductId === draft.fourthwallProductId,
          ),
      )
    )
      next.title = "This Fourthwall product is already linked. Edit its existing listing instead.";
    const title = draft.title || draft.name;
    if (!title?.trim()) next.title = "Title is required";
    if (
      !Number.isInteger(draft.priceUsdCents) ||
      (draft.category === "print"
        ? draft.priceUsdCents < 0
        : draft.priceUsdCents <= 0)
    )
      next.price = "Enter a valid price.";
    if (publishing && !isMail && !draft.imageUrl && !pendingImage)
      next.image = "Add a product image before publishing.";
    if (
      !isMail &&
      draft.imageUrl &&
      !pendingImage &&
      !isPermanentProductImage(String(draft.imageUrl))
    )
      next.image =
        "The selected image is only a temporary browser preview. Choose the image file again before saving.";
    if (
      !isMail &&
      String(draft.imageUrl || "").startsWith("/api/uploads/") &&
      !pendingImage
    )
      next.image =
        "This image was stored on Railway’s temporary disk and is no longer available. Choose Replace image, then save again.";
    if (isMail && !draft.theme?.trim()) next.theme = "Theme is required";
    if (
      kind === "originals" &&
      !["paper", "canvas"].includes(draft.artworkSurface)
    )
      next.artworkSurface = "Choose an artwork surface.";
    if (draft.inventory < 0) next.inventory = "Quantity cannot be negative.";
    if (
      publishing &&
      kind === "prints" &&
      (!Number.isInteger(draft.inventory) || draft.inventory < 0)
    )
      next.inventory = "Enter a valid available quantity.";
    if (isAceoProduct(draft)) {
      if (draft.inventory !== 0 && draft.inventory !== 1)
        next.inventory = "ACEO inventory must be zero or one.";
      if (draft.priceUsdCents <= 0)
        next.price = "ACEO price must be greater than zero.";
    }
    if (
      publishing &&
      kind === "prints" &&
      draft.category === "tshirt" &&
      !normalizeTshirtColors(draft.tshirtOptions).length
    )
      next.options = "Select at least one T-shirt color";
    if (publishing && kind === "prints" && draft.category === "print") {
      const optionErrors = validatePrintOptions(draft.printOptions);
      if (optionErrors.length) next.options = optionErrors[0];
    }
    if (publishing && draft.fourthwallVariantGroupEnabled) {
      const enabled: ProductFourthwallVariant[] = (
        draft.fourthwallVariants || []
      ).filter((variant: ProductFourthwallVariant) => variant.enabled);
      if (
        !enabled.length ||
        enabled.some((variant) => !variant.fourthwallProductId)
      )
        next.fourthwall =
          "Assign a Fourthwall product to every enabled international format.";
      if (
        new Set(enabled.map((variant) => variant.fourthwallProductId)).size !==
        enabled.length
      )
        next.fourthwall =
          "The same Fourthwall product cannot be assigned more than once.";
      for (const type of new Set(
        enabled.map((variant) => variant.variantType),
      )) {
        if (
          enabled.filter(
            (variant) => variant.variantType === type && variant.isDefault,
          ).length > 1
        )
          next.fourthwall = "Choose no more than one default size per format.";
      }
    }
    if (
      publishing &&
      isMail &&
      (!draft.expiresAt || Date.parse(draft.expiresAt) <= Date.now())
    )
      next.expiration = "Published Mystery Mail requires a future expiration";
    const duplicateSlug = productRepository
      .getAll()
      .some(
        (product: any) =>
          product.id !== id && product.slug && product.slug === draft.slug,
      );
    if (duplicateSlug)
      next.slug = "This slug is already used by another product";
    setErrors(next);
    if (Object.keys(next).length) titleRef.current?.focus();
    return !Object.keys(next).length;
  };
  const uploadImage = async (file: File) => {
    const body = new FormData();
    body.append("image", file);
    body.append("productId", draft.id);
    const password =
      sessionStorage.getItem("aida-admin-password") ||
      import.meta.env.VITE_ADMIN_PASSWORD ||
      "a0019280718";
    const response = await fetch("/api/admin/product-media", {
      method: "POST",
      headers: { "x-admin-password": password },
      body,
    });
    const contentType = response.headers.get("content-type") || "";
    const payload = contentType.includes("application/json")
      ? await response.json().catch(() => ({}))
      : {};
    if (!response.ok || !payload.imageUrl) {
      if (payload.error) throw new Error(payload.error);
      if (response.status === 404)
        throw new Error(
          "The image upload service is unavailable. Start the API server and try again.",
        );
      throw new Error(`Image upload failed (HTTP ${response.status}).`);
    }
    const permanentUrl = String(payload.imageUrl).trim();
    if (!isPermanentProductImage(permanentUrl))
      throw new Error(
        "The upload service did not return a permanent image URL.",
      );
    return permanentUrl;
  };
  const persist = async (publish = false) => {
    if (savingRef.current) return;
    if (galleryUploading) {
      setErrors((current) => ({
        ...current,
        image: "Wait for the additional images to finish uploading.",
      }));
      return;
    }
    if (!validate(publish)) return;
    const savingVersion = editVersionRef.current;
    const targetStatus =
      kind === "originals"
        ? publish
          ? "available"
          : normalizeOriginalStatus(draft.status, draft.available)
        : publish
          ? "published"
          : normalizeProductStatus(draft.status, draft.available);
    if (targetStatus === "published" && isMail) {
      const active = settings.studioMailPackages.find(
        (item) =>
          item.id !== draft.id &&
          item.status === "published" &&
          item.expiresAt &&
          Date.parse(item.expiresAt) > Date.now() &&
          item.inventory !== 0,
      );
      if (active) {
        if (
          !window.confirm(
            "Another Mystery Mail is currently active. Archive the current edition and publish this one?",
          )
        )
          return;
        productRepository.update("studio-mail", active.id, {
          status: "archived",
        });
      }
    }
    savingRef.current = true;
    setSaving(true);
    setErrors((current) => ({ ...current, save: "" }));
    let uploadedImageUrl = draft.imageUrl;
    try {
      if (pendingImage) uploadedImageUrl = await uploadImage(pendingImage);
    } catch (error) {
      setErrors((current) => ({
        ...current,
        save:
          error instanceof Error
            ? error.message
            : "Changes could not be saved. Your form values have been preserved.",
      }));
      setSaving(false);
      savingRef.current = false;
      return;
    }
    const now = new Date().toISOString();
    const normalizedPrintOptions = isAceoProduct(draft)
      ? undefined
      : kind === "prints" && draft.category === "print"
        ? normalizePrintOptions(draft.printOptions)
        : draft.printOptions;
    const aceoFields = isAceoProduct(draft)
      ? {
          dimension: ACEO_DIMENSION,
          inventory: Math.min(1, Math.max(0, draft.inventory ?? 1)),
          maxPerUser: 1,
          availableInTurkiye: true,
          availableInternationally: false,
          freeShippingInTurkiye: true,
          paintedLive: true,
          printOptions: undefined,
          tshirtOptions: undefined,
          mugOptions: undefined,
          stickerOptions: undefined,
          fourthwallProductId: undefined,
          fourthwallProductUrl: undefined,
          fourthwallLinkType: undefined,
        }
      : {};
    const final = {
      ...draft,
      ...aceoFields,
      priceCurrency: kind === "originals" && draft.priceCurrency !== "TRY" ? "USD" : "TRY",
      priceMinor: draft.priceUsdCents,
      ...(!isMail ? { imageUrl: uploadedImageUrl } : {}),
      printOptions: normalizedPrintOptions,
      printOptionWarnings:
        kind === "prints" && normalizedPrintOptions
          ? normalizedPrintOptions.sizes
              .filter((size: any) => formatPrintSize(size).mismatch)
              .map(
                (size: any) =>
                  `${size.label}: centimetre and inch measurements do not match. Review this size in admin.`,
              )
          : draft.printOptionWarnings,
      updatedAt: now,
      createdAt: draft.createdAt || now,
      status: targetStatus,
      ...(!isMail
        ? {
            available:
              targetStatus ===
              (kind === "originals" ? "available" : "published"),
          }
        : {}),
    };
    if (kind === "prints" && final.offerOriginalArtwork && final.category === "print" && final.fourthwallProductId && !final.originalArtworkId) {
      final.originalArtworkId = crypto.randomUUID();
    }
    let saved: ManagedProduct | StudioMailPackage;
    try {
      saved = kind === "prints" && final.originalArtworkId ? final : isNew
        ? productRepository.create(kind, final)
        : productRepository.update(kind, id, final);
      if (isMail && targetStatus === "published") {
        const latest = productRepository.getSettings();
        latest.mysteryMail = {
          ...latest.mysteryMail,
          storefrontMode: "active-edition",
          activeEditionId: final.id,
        };
        productRepository.replaceSettings(latest);
        setSettings(latest);
      }
      const latest = productRepository.getSettings();
      if (kind === "prints" && final.originalArtworkId) {
        latest.printProducts = isNew ? [...latest.printProducts, final] :
          latest.printProducts.map((print) => print.id === final.id ? final : print);
        if (final.offerOriginalArtwork) {
          const existingOriginal = latest.originalProducts.find((item) => item.id === final.originalArtworkId);
          const original = {
            ...(existingOriginal || {
              id: final.originalArtworkId, kind: "original", name: final.name,
              description: "", imageUrl: final.imageUrl, galleryImages: final.galleryImages || [], dimension: "",
              priceCurrency: "TRY", priceMinor: 0, priceUsdCents: 0,
              available: false, status: "unavailable", maxPerUser: 1,
              availableInTurkiye: true, availableInternationally: false,
            } as ManagedProduct),
            ...originalEdits,
            imageUrl: originalEdits.imageUrl || existingOriginal?.imageUrl || final.imageUrl,
          };
          latest.originalProducts = existingOriginal
            ? latest.originalProducts.map((item) => item.id === original.id ? original : item)
            : [...latest.originalProducts, original];
        }
      }
      await saveShopSettingsAndWait(latest);
      setSettings(latest);
      // Keep the editor in sync with the exact record that was persisted.
      // This also prevents a settings refresh from restoring the pre-edit
      // snapshot after an update.
      if (editVersionRef.current === savingVersion) {
        setDraft(structuredClone(saved));
        setPendingImage(null);
        setImagePreview("");
      }
    } catch (error) {
      setErrors({
        save:
          error instanceof Error ? error.message : "Product could not be saved",
      });
      setSaving(false);
      savingRef.current = false;
      return;
    }
    setDirty(editVersionRef.current !== savingVersion);
    setSavedAt(now);
    setSaving(false);
    savingRef.current = false;
    if (isNew) navigate(`/admin/${kind}/${final.id}`, { replace: true });
  };
  const imageChange = (file?: File) => {
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setErrors((x) => ({ ...x, image: "Use JPEG, PNG or WebP" }));
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setErrors((x) => ({
        ...x,
        image: "Image must be under 10 MB",
      }));
      return;
    }
    if (imagePreview) URL.revokeObjectURL(imagePreview);
    setPendingImage(file);
    setImagePreview(URL.createObjectURL(file));
    setErrors((current) => ({ ...current, image: "" }));
    setDirty(true);
    editVersionRef.current += 1;
  };
  const validImageFile = (file: File) => {
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setErrors((current) => ({ ...current, image: "Use JPEG, PNG or WebP" }));
      return false;
    }
    if (file.size > 10 * 1024 * 1024) {
      setErrors((current) => ({
        ...current,
        image: "Each image must be under 10 MB",
      }));
      return false;
    }
    return true;
  };
  const addGalleryImages = async (
    files: File[],
    fieldName: "galleryImagesTurkiye" | "galleryImagesInternational",
  ) => {
    const accepted = files.filter(validImageFile);
    if (!accepted.length) return;
    setGalleryUploading(true);
    setErrors((current) => ({ ...current, image: "" }));
    try {
      const uploaded = await Promise.all(accepted.map(uploadImage));
      update({
        [fieldName]: Array.from(
          new Set([...(draft[fieldName] || []), ...uploaded]),
        ),
      });
    } catch (error) {
      setErrors((current) => ({
        ...current,
        image:
          error instanceof Error
            ? error.message
            : "Additional images could not be uploaded.",
      }));
    } finally {
      setGalleryUploading(false);
    }
  };
  const makeDefaultImage = (
    url: string,
    fieldName: "galleryImagesTurkiye" | "galleryImagesInternational",
  ) => {
    const previousDefault = draft.imageUrl;
    if (imagePreview) URL.revokeObjectURL(imagePreview);
    setPendingImage(null);
    setImagePreview("");
    update({
      imageUrl: url,
      [fieldName]: Array.from(
        new Set([
          ...(previousDefault ? [previousDefault] : []),
          ...(draft[fieldName] || []).filter((image: string) => image !== url),
        ]),
      ),
    });
  };
  const setSizes = (sizes: any[]) =>
    update({
      printOptions: {
        ...draft.printOptions,
        sizes: normalizePrintSizes(sizes),
      },
    });
  const changeSize = (index: number, patch: any) => {
    const sizes = [...(draft.printOptions?.sizes || [])];
    const usesCentimetres = "widthCm" in patch || "heightCm" in patch;
    sizes[index] = {
      ...sizes[index],
      ...(usesCentimetres ? { widthIn: undefined, heightIn: undefined } : {}),
      ...patch,
    };
    setSizes(sizes);
  };
  const moveSize = (index: number, direction: -1 | 1) => {
    const sizes = [...draft.printOptions.sizes];
    [sizes[index], sizes[index + direction]] = [
      sizes[index + direction],
      sizes[index],
    ];
    setSizes(sizes);
  };
  const changeFraming = (patch: any) =>
    update({
      printOptions: {
        ...draft.printOptions,
        framing: { ...draft.printOptions.framing, ...patch },
      },
    });
  const title =
    draft.title ||
    draft.name ||
    `New ${isMail ? "Mystery Mail edition" : kind.slice(0, -1)}`;
  if (!isNew && !existing)
    return (
      <AdminLayout title="Product not found">
        <div className="border border-coral/20 bg-paper p-8">
          <h2 className="text-xl font-bold">Product not found</h2>
          <p className="mt-2 text-sm text-ink/55">
            No product with ID “{id}” exists in the canonical catalog.
          </p>
          <button
            onClick={() => navigate(`/admin/${kind}`)}
            className="button-primary mt-5"
          >
            Return to catalog
          </button>
        </div>
      </AdminLayout>
    );
  return (
    <AdminLayout title={title}>
      {kind === "prints" && isNew && (
        <section className="mb-6 border border-ink/15 bg-paper p-5">
          <h2 className="font-serif text-2xl">Fourthwall Catalog</h2>
          <p className="mt-2 text-sm">
            Choose a Fourthwall product to reuse its title, description and images.
            Set its Türkiye price and local options before publishing.
          </p>
          <label className="mt-3 block">
            Search Fourthwall products
            <input
              className={field}
              value={catalogSearch}
              onChange={(event) => setCatalogSearch(event.target.value)}
            />
          </label>
          <label className="mt-3 block">
            Fourthwall product
            <select
              className={field}
              disabled={fourthwall.loading || fourthwall.error}
              value={draft.fourthwallProductId || ""}
              onChange={(event) => {
                const product = fourthwall.products.find(
                  (candidate) => candidate.id === event.target.value,
                );
                if (!product) return;
                const gallery = product.images
                  .map((image) => image.url)
                  .filter((url) => url !== product.primaryImage?.url);
                update({
                  name: product.name,
                  slug: product.slug || slugify(product.name) || draft.id,
                  description: product.description || "",
                  fullDescription: product.description || "",
                  imageUrl: product.primaryImage?.url || "",
                  altText: product.primaryImage?.alt || product.name,
                  galleryImagesTurkiye: gallery,
                  galleryImagesInternational: gallery,
                  fourthwallProductId: product.id,
                  fourthwallProductUrl: product.externalUrl,
                  fourthwallLinkType: "exact",
                  useFourthwallPresentation: true,
                  ...(draft.fourthwallProductId !== product.id ? {
                    fourthwallVariantGroupEnabled: false,
                    fourthwallDefaultFormat: undefined,
                    fourthwallVariants: [],
                  } : {}),
                  availableInternationally: true,
                });
              }}
            >
              <option value="" disabled>
                {fourthwall.loading ? "Loading catalog…" : "Select a product"}
              </option>
              {fourthwall.products
                .filter((product) =>
                  product.id === draft.fourthwallProductId ||
                  product.name.toLowerCase().includes(catalogSearch.trim().toLowerCase()),
                )
                .map((product) => {
                  const linked = settings.printProducts.some(
                    (entry) =>
                      entry.fourthwallProductId === product.id ||
                      entry.fourthwallVariants?.some(
                        (variant) => variant.fourthwallProductId === product.id,
                      ),
                  );
                  return (
                    <option key={product.id} value={product.id} disabled={linked}>
                      {fourthwallAdminLabel(product, settings.fourthwallClassifications)}
                      {linked ? " · Already linked" : ""}
                      {!product.available ? " · Unavailable on Fourthwall" : ""}
                    </option>
                  );
                })}
            </select>
          </label>
          {draft.category === "print" && draft.fourthwallProductId && (() => {
            const primaryFormat = draft.fourthwallDefaultFormat === "framed" ? "framed" : "poster";
            const relatedFormat = primaryFormat === "poster" ? "framed" : "poster";
            const related = (draft.fourthwallVariants || []).find((option: ProductFourthwallVariant) =>
              option.id === "related-format");
            const configure = (format: "poster" | "framed", relatedId?: string) => {
              const primary = fourthwall.products.find((product) => product.id === draft.fourthwallProductId);
              if (!primary) return;
              const other = fourthwall.products.find((product) => product.id === relatedId);
              const makeOption = (product: typeof primary, variantType: string, id: string, sortOrder: number) => ({
                id, variantType, sortOrder, enabled: true, isDefault: true,
                label: variantType === "poster" ? "Poster" : "Framed",
                fourthwallProductId: product.id, fourthwallProductUrl: product.externalUrl,
              });
              update({
                fourthwallDefaultFormat: format,
                fourthwallVariantGroupEnabled: true,
                fourthwallVariants: [
                  makeOption(primary, format, "primary-format", 0),
                  ...(other ? [makeOption(other, format === "poster" ? "framed" : "poster", "related-format", 1)] : []),
                  ...(draft.fourthwallVariants || []).filter((option: ProductFourthwallVariant) =>
                    !["primary-format", "related-format"].includes(option.id)),
                ],
              });
            };
            return <>
              <label className="mt-3 block">Primary format
                <select className={field} value={primaryFormat} onChange={(event) =>
                  configure(event.target.value === "framed" ? "framed" : "poster", related?.fourthwallProductId)}>
                  <option value="poster">Poster print</option><option value="framed">Framed print</option>
                </select>
              </label>
              <label className="mt-3 block">Search related {relatedFormat} products
                <input className={field} value={relatedSearch} onChange={(event) => setRelatedSearch(event.target.value)} />
              </label>
              <label className="mt-3 block">Related {relatedFormat} product
                <span className="block text-sm">
                  <input type="checkbox" checked={relatedOnly} onChange={(event) => setRelatedOnly(event.target.checked)} /> Show only classified {relatedFormat} products
                </span>
                <select className={field} value={related?.fourthwallProductId || ""} onChange={(event) => configure(primaryFormat, event.target.value)}>
                  <option value="">None</option>
                  {fourthwall.products.filter((product) => product.id !== draft.fourthwallProductId &&
                    (product.id === related?.fourthwallProductId ||
                      ((!relatedOnly || fourthwallAdminType(product, settings.fourthwallClassifications)?.toLowerCase() === relatedFormat) &&
                        fourthwallAdminLabel(product, settings.fourthwallClassifications).toLowerCase().includes(relatedSearch.trim().toLowerCase()))))
                    .sort((first, second) => Number(fourthwallAdminType(second, settings.fourthwallClassifications)?.toLowerCase() === relatedFormat)
                      - Number(fourthwallAdminType(first, settings.fourthwallClassifications)?.toLowerCase() === relatedFormat))
                    .map((product) => <option key={product.id} value={product.id} disabled={
                      settings.printProducts.some((listing) => listing.id !== draft.id &&
                        (listing.fourthwallProductId === product.id || listing.fourthwallVariants?.some(
                          (option) => option.fourthwallProductId === product.id)))
                    }>{fourthwallAdminLabel(product, settings.fourthwallClassifications)}</option>)}
                </select>
              </label>
              <details className="mt-4">
                <summary>Additional Fourthwall sizes and formats</summary>
                <FourthwallProductConnection product={draft as ManagedProduct} onChange={update} />
              </details>
            </>;
          })()}
          {fourthwall.error && <p role="alert">Fourthwall catalog could not be loaded.</p>}
        </section>
      )}
      {isMail && (
        <section className="mb-6 border border-ink/10 bg-paper p-5">
          <p className="text-xs font-bold uppercase tracking-wider text-ink/45">
            Public Mystery Mail page
          </p>
          <fieldset className="mt-4 grid gap-3 md:grid-cols-2">
            <legend className="sr-only">
              Public Mystery Mail availability
            </legend>
            <label className="flex min-h-16 items-start gap-3 border border-ink/15 p-4">
              <input
                type="radio"
                name="mystery-storefront-mode"
                value="active-edition"
                checked={
                  settings.mysteryMail.storefrontMode === "active-edition"
                }
                onChange={() => setStorefrontMode("active-edition")}
                className="mt-1"
              />
              <span>
                <strong className="block">Show active edition</strong>
                <span className="text-xs text-ink/50">
                  Use the selected published edition, its price and ordering
                  window.
                </span>
              </span>
            </label>
            <label className="flex min-h-16 items-start gap-3 border border-ink/15 p-4">
              <input
                type="radio"
                name="mystery-storefront-mode"
                value="not-available-yet"
                checked={
                  settings.mysteryMail.storefrontMode === "not-available-yet"
                }
                onChange={() => setStorefrontMode("not-available-yet")}
                className="mt-1"
              />
              <span>
                <strong className="block">Show “Not available yet”</strong>
                <span className="text-xs text-ink/50">
                  The page stays visible, but visitors see that no edition is
                  currently available.
                </span>
              </span>
            </label>
          </fieldset>
          {settings.mysteryMail.storefrontMode === "active-edition" && (
            <label className="mt-4 block max-w-md text-sm font-semibold">
              Active public edition
              <select
                value={settings.mysteryMail.activeEditionId || ""}
                onChange={(e) =>
                  updateMysteryMailSettings({ activeEditionId: e.target.value })
                }
                className={field}
              >
                <option value="">Select an edition</option>
                {settings.studioMailPackages
                  .filter((edition) =>
                    ["published", "sold_out"].includes(edition.status),
                  )
                  .map((edition) => (
                    <option key={edition.id} value={edition.id}>
                      {edition.title}
                    </option>
                  ))}
              </select>
              {!settings.mysteryMail.activeEditionId && (
                <span className="mt-1 block text-xs text-coral">
                  Select a published edition to show purchase information.
                </span>
              )}
            </label>
          )}
          {settings.mysteryMail.storefrontMode === "not-available-yet" && (
            <div className="mt-5 border-t border-ink/10 pt-5">
              <p className="eyebrow">Public preview</p>
              <h2 className="mt-2 text-2xl">
                {settings.mysteryMail.emptyState?.heading}
              </h2>
              <p className="mt-2 max-w-2xl text-sm text-ink/60">
                {settings.mysteryMail.emptyState?.description}
              </p>
              <a
                href="/shop/turkiye/mystery-mail"
                className="button-secondary mt-4"
              >
                View storefront
              </a>
              <details className="mt-5 border-t border-ink/10 pt-4">
                <summary className="cursor-pointer text-sm font-semibold">
                  Empty-state message
                </summary>
                <div className="mt-4 grid gap-4 md:grid-cols-2">
                  {[
                    ["eyebrow", "Eyebrow"],
                    ["heading", "Heading"],
                    ["description", "Description"],
                    ["supportingLine", "Supporting line"],
                    ["primaryCtaLabel", "CTA label"],
                    ["primaryCtaUrl", "CTA destination"],
                  ].map(([key, label]) => (
                    <label key={key} className="text-sm font-semibold">
                      {label}
                      <input
                        value={
                          (settings.mysteryMail.emptyState as any)?.[key] || ""
                        }
                        onChange={(e) =>
                          updateMysteryMailSettings({
                            emptyState: { [key]: e.target.value },
                          })
                        }
                        className={field}
                      />
                    </label>
                  ))}
                </div>
              </details>
            </div>
          )}
        </section>
      )}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_260px] xl:grid-cols-[minmax(0,1fr)_300px]">
        <Tabs defaultValue="information" className="min-w-0">
          <TabsList className="h-auto w-fit flex-wrap justify-start">
            <TabsTrigger value="information">Information</TabsTrigger>
            <TabsTrigger value="pricing">Pricing &amp; inventory</TabsTrigger>
            <TabsTrigger value="options">Options &amp; channels</TabsTrigger>
          </TabsList>
          <TabsContent value="information" forceMount className="space-y-4 data-[state=inactive]:hidden">
          <FormSection
            title={isMail ? "Edition information" : "Product information"}
          >
            {kind === "prints" && !isMail && (
              <label>
                Product type
                <select
                  value={draft.category || "print"}
                  onChange={(e) => {
                    const next = e.target.value;
                    if (
                      next !== draft.category &&
                      (draft.printOptions || draft.tshirtOptions)
                    ) {
                      if (
                        !window.confirm(
                          "Changing the category will remove incompatible product options.",
                        )
                      )
                        return;
                    }
                    update({
                      category: next,
                      ...(next === "aceo"
                        ? {
                            priceUsdCents:
                              draft.category === "aceo" &&
                              draft.priceUsdCents > 0
                                ? draft.priceUsdCents
                                : ACEO_DEFAULT_PRICE_MINOR,
                            inventory: 1,
                            maxPerUser: 1,
                            dimension: ACEO_DIMENSION,
                            availableInTurkiye: true,
                            availableInternationally: false,
                            freeShippingInTurkiye: true,
                            paintedLive: true,
                            fourthwallProductId: undefined,
                            fourthwallProductUrl: undefined,
                            fourthwallLinkType: undefined,
                          }
                        : {}),
                      printOptions:
                        next === "print"
                          ? draft.printOptions || newLocalPrintOptions()
                          : undefined,
                      tshirtOptions:
                        next === "tshirt"
                          ? { availableColors: [], colors: [] }
                          : undefined,
                      mugOptions:
                        next === "mug" ? { color: "white" } : undefined,
                      stickerOptions: next === "sticker" ? {} : undefined,
                    });
                  }}
                  className={field}
                >
                  <option value="tshirt">T-shirt</option>
                  <option value="mug">Mug</option>
                  <option value="print">Print</option>
                  <option value="sticker">Sticker</option>
                  {draft.category === "aceo" && <option value="aceo" disabled>Legacy ACEO</option>}
                </select>
              </label>
            )}
            {(kind === "prints" && (isNew || draft.useFourthwallPresentation)) ? (
              <div className="flex items-center gap-4">
                {draft.imageUrl && <img src={draft.imageUrl} alt="" className="h-20 w-20 object-contain" />}
                <div><strong>{draft.name || "Select a Fourthwall product"}</strong>
                  <p className="text-sm text-ink/60">{draft.description}</p></div>
              </div>
            ) : <>
            <label>
              {isMail ? "Mystery Mail name" : "Product title"}
              <input
                ref={titleRef}
                value={isMail ? draft.title || "" : draft.name || ""}
                onChange={(e) => {
                  const value = e.target.value;
                  update(
                    isMail
                      ? { title: value, slug: draft.slug || slugify(value) }
                      : { name: value, slug: draft.slug || slugify(value) },
                  );
                }}
                className={field}
                aria-invalid={!!errors.title}
              />
              {errors.title && <ErrorText>{errors.title}</ErrorText>}
            </label>
            {isMail && (
              <label>
                Mystery Mail name — Turkish
                <input
                  value={draft.titleTr || ""}
                  onChange={(e) => update({ titleTr: e.target.value })}
                  className={field}
                  lang="tr"
                />
                <span className="mt-1 block text-xs text-ink/45">
                  Shown when the storefront language is Turkish.
                </span>
              </label>
            )}
            {!isMail && (
              <label>
                Slug
                <input
                  value={draft.slug || ""}
                  onChange={(e) => update({ slug: slugify(e.target.value) })}
                  className={field}
                />
                {errors.slug && <ErrorText>{errors.slug}</ErrorText>}
                <span className="mt-1 block text-xs text-ink/45">
                  Public URL: /{kind}/{draft.slug || "product-slug"}
                </span>
              </label>
            )}
            {isMail && (
              <label>
                Vague subtitle
                <input
                  value={draft.vagueSubtitle || draft.theme}
                  onChange={(e) =>
                    update({
                      vagueSubtitle: e.target.value,
                      theme: e.target.value,
                    })
                  }
                  className={field}
                />
                {errors.theme && <ErrorText>{errors.theme}</ErrorText>}
              </label>
            )}
            <label>
              {isMail ? "Teaser description" : "Short description"}
              <Textarea
                value={
                  isMail
                    ? draft.shortDescription || ""
                    : draft.description || ""
                }
                onChange={(e) =>
                  update(
                    isMail
                      ? { shortDescription: e.target.value }
                      : { description: e.target.value },
                  )
                }
                className={area}
              />
            </label>
            {isMail && (
              <label>
                Teaser description — Turkish
                <Textarea
                  value={draft.shortDescriptionTr || ""}
                  onChange={(e) =>
                    update({ shortDescriptionTr: e.target.value })
                  }
                  className={area}
                  lang="tr"
                />
                <span className="mt-1 block text-xs text-ink/45">
                  Shown when the storefront language is Turkish.
                </span>
              </label>
            )}
            {!isMail && (
              <label className="md:col-span-2">
                Full description{" "}
                <span className="font-normal text-ink/45">(optional)</span>
                <Textarea
                  value={draft.fullDescription || ""}
                  onChange={(e) => update({ fullDescription: e.target.value })}
                  className={area}
                />
              </label>
            )}
            {kind === "originals" && (
              <>
                <label>
                  Year
                  <input
                    className={field}
                    type="number"
                    min="1900"
                    max="2100"
                    value={draft.year || new Date().getFullYear()}
                    onChange={(e) => update({ year: Number(e.target.value) })}
                  />
                </label>
                <label className="md:col-span-2">
                  Artwork story
                  <Textarea
                    className={area}
                    value={draft.story || ""}
                    onChange={(e) => update({ story: e.target.value })}
                  />
                </label>
                <label className="md:col-span-2">
                  Inspired while listening to
                  <input
                    className={field}
                    value={draft.inspiredBySong || ""}
                    onChange={(e) => update({ inspiredBySong: e.target.value })}
                  />
                </label>
              </>
            )}
            </>}
          </FormSection>
          {!isMail && !(kind === "prints" && (isNew || draft.useFourthwallPresentation)) && (
            <FormSection title="Product images">
              {String(draft.imageUrl || "").startsWith("/api/uploads/") &&
                !pendingImage && (
                  <div
                    role="alert"
                    className="md:col-span-2 border border-coral/30 bg-coral/5 p-4 text-sm text-coral"
                  >
                    <strong>
                      This image exists only in your browser cache.
                    </strong>
                    <p className="mt-1 text-ink/65">
                      Select Replace image below. The replacement will be stored
                      in PostgreSQL and will appear on every device.
                    </p>
                  </div>
                )}
              <div className="flex flex-wrap gap-5">
                {imagePreview || draft.imageUrl ? (
                  <div className="relative">
                    <img
                      src={imagePreview || draft.imageUrl}
                      alt="Product preview"
                      className="h-40 w-40 object-cover"
                    />
                    <button
                      onClick={() => {
                        if (
                          !window.confirm(
                            "Remove this product image? This takes effect when you save.",
                          )
                        )
                          return;
                        if (imagePreview) URL.revokeObjectURL(imagePreview);
                        setPendingImage(null);
                        setImagePreview("");
                        update({ imageUrl: "" });
                      }}
                      className="absolute right-1 top-1 flex h-10 w-10 items-center justify-center bg-paper shadow"
                      aria-label="Remove image"
                    >
                      <Trash2 size={17} />
                    </button>
                  </div>
                ) : (
                  <div className="flex h-40 w-40 items-center justify-center bg-ink/5 text-ink/35">
                    <ImagePlus />
                  </div>
                )}
                <label className="flex h-11 cursor-pointer items-center border border-ink/20 px-4 text-sm font-semibold">
                  {imagePreview || draft.imageUrl
                    ? "Replace image"
                    : "Choose image"}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) => imageChange(e.target.files?.[0])}
                    className="sr-only"
                  />
                </label>
              </div>
              {errors.image && <ErrorText>{errors.image}</ErrorText>}
              {(
                [
                  [
                    "galleryImagesTurkiye",
                    "Türkiye additional images",
                    "Shown to visitors whose shipping country is Türkiye.",
                  ],
                  [
                    "galleryImagesInternational",
                    "International additional images",
                    "Shown to visitors whose shipping country is outside Türkiye.",
                  ],
                ] as const
              ).map(([fieldName, heading, description]) => (
                <div
                  key={fieldName}
                  className="md:col-span-2 border-t border-ink/10 pt-5"
                >
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="font-semibold">{heading}</h3>
                      <p className="text-xs text-ink/45">{description}</p>
                    </div>
                    <label className="flex h-11 cursor-pointer items-center border border-ink/20 px-4 text-sm font-semibold">
                      {galleryUploading ? "Uploading…" : "Add images"}
                      <input
                        type="file"
                        multiple
                        disabled={galleryUploading}
                        accept="image/jpeg,image/png,image/webp"
                        onChange={(event) => {
                          void addGalleryImages(
                            Array.from(event.target.files || []),
                            fieldName,
                          );
                          event.currentTarget.value = "";
                        }}
                        className="sr-only"
                      />
                    </label>
                  </div>
                  {draft[fieldName]?.length ? (
                    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
                      {draft[fieldName].map((url: string, index: number) => (
                        <div
                          key={`${url}-${index}`}
                          className="border border-ink/10 p-2"
                        >
                          <img
                            src={url}
                            alt={`Additional product image ${index + 1}`}
                            className="aspect-square w-full object-cover"
                          />
                          <div className="mt-2 flex flex-wrap gap-2">
                            <button
                              type="button"
                              className="text-xs font-semibold underline"
                              onClick={() => makeDefaultImage(url, fieldName)}
                            >
                              Make default
                            </button>
                            <button
                              type="button"
                              className="text-xs text-coral underline"
                              onClick={() =>
                                update({
                                  [fieldName]: draft[fieldName].filter(
                                    (image: string) => image !== url,
                                  ),
                                })
                              }
                            >
                              Remove
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-sm text-ink/45">
                      No {heading.toLowerCase()} yet.
                    </p>
                  )}
                </div>
              ))}
              <p className="text-xs text-ink/45">
                JPEG, PNG or WebP, up to 10 MB each. The large image above is
                the default.
              </p>
            </FormSection>
          )}
          </TabsContent>
          <TabsContent value="pricing" forceMount className="space-y-4 data-[state=inactive]:hidden">
          {kind === "prints" && draft.category === "print" && draft.fourthwallProductId && (
            <FormSection title="Original Artwork">
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={Boolean(draft.offerOriginalArtwork)}
                  onChange={(event) => update({ offerOriginalArtwork: event.target.checked })} />
                Offer original artwork
              </label>
              {draft.offerOriginalArtwork && <>
                <label>Artwork record
                  <select className={field} value={draft.originalArtworkId || ""} onChange={(event) => { setOriginalEdits({}); update({ originalArtworkId: event.target.value || undefined }); }}>
                    <option value="">Create from this product on save</option>
                    {settings.originalProducts.filter((original) => !settings.printProducts.some((print) => print.id !== draft.id && print.originalArtworkId === original.id))
                      .map((original) => <option key={original.id} value={original.id}>{original.name}</option>)}
                  </select>
                </label>
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={Boolean(draft.showOriginalArtwork)}
                    onChange={(event) => update({ showOriginalArtwork: event.target.checked })} />
                  Show on Originals page
                </label>
                {draft.originalArtworkId && <Link className="button-link" href={`/admin/originals/${draft.originalArtworkId}`}>Edit original price, availability and artwork details</Link>}
                {(() => {
                  const original = { ...settings.originalProducts.find((item) => item.id === draft.originalArtworkId), ...originalEdits };
                  const edit = (changes: Partial<ManagedProduct>) => {
                    setOriginalEdits((current) => ({ ...current, ...changes }));
                    update({ offerOriginalArtwork: true });
                  };
                  return <>
                    <label>Original price (TRY)
                      <input className={field} type="number" min="0" step=".01"
                        value={original.priceCurrency === "TRY" ? (original.priceMinor ?? 0) / 100 : ""}
                        onChange={(event) => {
                          const price = usdToCents(event.target.value);
                          edit({ priceCurrency: "TRY", priceMinor: price, priceUsdCents: price });
                        }} />
                    </label>
                    <label>Availability
                      <select className={field} value={["available", "reserved", "sold"].includes(original.status || "") ? original.status : "unavailable"}
                        onChange={(event) => edit({ status: event.target.value as OriginalStatus, available: event.target.value === "available" })}>
                        <option value="available">Available</option><option value="reserved">Reserved</option>
                        <option value="sold">Sold</option><option value="unavailable">Unavailable</option>
                      </select>
                    </label>
                    <label>Actual dimensions<input className={field} value={original.dimension || ""} onChange={(event) => edit({ dimension: event.target.value })} /></label>
                    <label>Medium<input className={field} value={original.originalMedium || ""} onChange={(event) => edit({ originalMedium: event.target.value })} /></label>
                    <label>Original description<Textarea value={original.description || ""} onChange={(event) => edit({ description: event.target.value })} /></label>
                    <label>Artwork image
                      <select className={field} value={original.imageUrl || ""} onChange={(event) => edit({ imageUrl: event.target.value })}>
                        <option value="">Use the product image</option>
                        {[...new Set<string>([original.imageUrl, draft.imageUrl, ...(draft.galleryImages || []), ...(draft.galleryImagesTurkiye || [])].filter(Boolean))].map((url, index) =>
                          <option key={url} value={url}>Artwork image {index + 1}</option>)}
                      </select>
                    </label>
                  </>;
                })()}
              </>}
            </FormSection>
          )}
          <FormSection title={kind === "prints" ? "Türkiye pricing" : isMail ? "Price and availability" : "Pricing"}>
            <label>
              {kind === "originals"
                ? "Base price in USD"
                : isMail
                  ? "Price in TRY"
                  : draft.category === "print"
                    ? "Starting price in TRY"
                    : "Price in TRY"}
              <div className="relative">
                <span className="absolute left-3 top-3 text-sm">
                  {kind === "originals" && draft.priceCurrency !== "TRY" ? "$" : "₺"}
                </span>
                <input
                  inputMode="decimal"
                  type="number"
                  min="0"
                  step="0.01"
                  value={draft.priceUsdCents / 100 || ""}
                  onChange={(e) =>
                    update({ priceUsdCents: usdToCents(e.target.value) })
                  }
                  className={`${field} pl-7`}
                />
              </div>
              <span className="mt-1 block text-xs text-ink/45">
                {kind === "originals" && draft.priceCurrency !== "TRY"
                  ? "Original prices are stored in USD. The Türkiye shop automatically displays the current TRY equivalent."
                  : draft.category === "print"
                    ? "Enter the smallest base-size price in Turkish lira."
                    : "Enter the customer price in Turkish lira."}
              </span>
              {errors.price && <ErrorText>{errors.price}</ErrorText>}
            </label>
            {kind !== "originals" &&
              draft.pricingMigration &&
              !draft.pricingMigrationReviewed && (
                <div className="md:col-span-2 border border-coral/30 bg-coral/5 p-4 text-sm">
                  <strong className="text-coral">
                    This price was converted from USD. Review it before
                    publishing.
                  </strong>
                  <p className="mt-2 text-ink/60">
                    Rate: {draft.pricingMigration.appliedConversionRate} ·{" "}
                    {draft.pricingMigration.conversionDate}
                  </p>
                  <button
                    type="button"
                    className="button-secondary mt-3"
                    onClick={() => update({ pricingMigrationReviewed: true })}
                  >
                    Confirm reviewed TRY price
                  </button>
                </div>
              )}
            {isMail && (
              <>
                <label>
                  Available quantity
                  <input
                    type="number"
                    min="0"
                    value={draft.inventory}
                    onChange={(e) =>
                      update({ inventory: Math.max(0, Number(e.target.value)) })
                    }
                    className={field}
                  />
                  <span className="mt-1 block text-xs text-ink/45">
                    How many can currently be ordered?
                  </span>
                  {errors.inventory && (
                    <ErrorText>{errors.inventory}</ErrorText>
                  )}
                </label>
                <label>
                  Maximum per basket
                  <input
                    type="number"
                    min="1"
                    value={draft.maximumQuantity || 1}
                    onChange={(e) =>
                      update({
                        maximumQuantity: Math.max(1, Number(e.target.value)),
                      })
                    }
                    className={field}
                  />
                </label>
              </>
            )}
          </FormSection>
          <div className="border border-ink/10 bg-paper p-5">
            <SaleEditor
              regularPriceMinor={draft.priceUsdCents}
              currency={kind === "originals" && draft.priceCurrency !== "TRY" ? "USD" : "TRY"}
              sale={draft.sale}
              onChange={(sale) => update({ sale })}
            />
          </div>
          <FormSection title={isMail ? "Order window" : "Inventory"}>
            {isMail ? (
              <>
                <label>
                  Available until (Istanbul time)
                  <input
                    type="datetime-local"
                    value={
                      draft.expiresAt
                        ? new Date(draft.expiresAt).toISOString().slice(0, 16)
                        : ""
                    }
                    onChange={(e) =>
                      update({
                        expiresAt: e.target.value
                          ? new Date(e.target.value).toISOString()
                          : "",
                      })
                    }
                    className={field}
                  />
                  {errors.expiration && (
                    <ErrorText>{errors.expiration}</ErrorText>
                  )}
                </label>
                <label>
                  Time zone
                  <input readOnly value="Europe/Istanbul" className={field} />
                  {draft.expiresAt && (
                    <span className="mt-1 block text-xs text-ink/45">
                      Deadline:{" "}
                      {new Date(draft.expiresAt).toLocaleString("en-GB", {
                        timeZone: "Europe/Istanbul",
                        dateStyle: "medium",
                        timeStyle: "short",
                      })}{" "}
                      Istanbul time
                    </span>
                  )}
                </label>
              </>
            ) : (
              <>
                {kind === "originals" && (
                  <>
                    <label>
                      Dimensions
                      <input
                        value={draft.dimension || ""}
                        onChange={(e) => update({ dimension: e.target.value })}
                        className={field}
                      />
                    </label>
                    <fieldset
                      className="md:col-span-2"
                      aria-describedby="artwork-surface-help artwork-surface-error"
                    >
                      <legend className="font-semibold">Artwork surface</legend>
                      <p
                        id="artwork-surface-help"
                        className="mt-1 text-sm text-ink/50"
                      >
                        Choose the physical surface used for this original work.
                      </p>
                      <div className="mt-3 grid gap-3 sm:grid-cols-2">
                        {(
                          Object.entries(ARTWORK_SURFACE_LABELS) as [
                            ArtworkSurface,
                            string,
                          ][]
                        ).map(([value, label]) => (
                          <label
                            key={value}
                            className={`flex min-h-12 cursor-pointer items-center gap-3 border p-4 transition-colors focus-within:ring-2 focus-within:ring-coral ${
                              draft.artworkSurface === value
                                ? "border-coral bg-coral/5"
                                : "border-ink/15 bg-paper"
                            }`}
                          >
                            <input
                              type="radio"
                              name="artworkSurface"
                              value={value}
                              checked={draft.artworkSurface === value}
                              onChange={() => update({ artworkSurface: value })}
                              aria-invalid={Boolean(errors.artworkSurface)}
                            />
                            <span className="font-semibold">{label}</span>
                            {draft.artworkSurface === value && (
                              <span className="ml-auto text-xs font-bold uppercase tracking-wider text-coral">
                                Selected
                              </span>
                            )}
                          </label>
                        ))}
                      </div>
                      {errors.artworkSurface && (
                        <span id="artwork-surface-error">
                          <ErrorText>{errors.artworkSurface}</ErrorText>
                        </span>
                      )}
                    </fieldset>
                  </>
                )}
                {kind === "prints" && (
                  <label>
                    {isAceoProduct(draft)
                      ? "Edition inventory"
                      : "Available quantity"}
                    <input
                      type="number"
                      min="0"
                      max={isAceoProduct(draft) ? 1 : undefined}
                      readOnly={isAceoProduct(draft)}
                      value={draft.inventory ?? 0}
                      onChange={(e) =>
                        update({
                          inventory: Math.max(0, Number(e.target.value)),
                        })
                      }
                      className={`${field} ${isAceoProduct(draft) ? "bg-ink/5" : ""}`}
                    />
                    <span className="mt-1 block text-xs text-ink/45">
                      {isAceoProduct(draft)
                        ? "One of one. Inventory becomes zero when collected."
                        : "How many can currently be ordered?"}
                    </span>
                    {errors.inventory && (
                      <ErrorText>{errors.inventory}</ErrorText>
                    )}
                  </label>
                )}
              </>
            )}
          </FormSection>
          </TabsContent>
          <TabsContent value="options" forceMount className="space-y-4 data-[state=inactive]:hidden">
          {kind === "prints" && (draft.fourthwallProductId || draft.fourthwallVariants?.length > 0) && (
            <FormSection title="International availability">
              {[...new Set<string>([draft.fourthwallProductId, ...(draft.fourthwallVariants || []).map((mapping: { fourthwallProductId: string }) => mapping.fourthwallProductId)].filter(Boolean))].map((productId) => {
                const item = fourthwall.products.find((entry) => entry.id === productId);
                const mappings = (draft.fourthwallVariants || []).filter((entry: { fourthwallProductId: string }) => entry.fourthwallProductId === productId);
                return <div key={productId} className="min-w-0 rounded-md border p-3">
                  <div className="flex items-center gap-2">
                    <AdminThumbnail src={item?.primaryImage?.url} />
                    <div className="min-w-0"><strong>{item?.name || productId}</strong>
                      <p className="text-xs text-muted-foreground">{mappings.map((entry: { label: string; sizeLabel?: string }) => [entry.label, entry.sizeLabel].filter(Boolean).join(" · ")).join(", ") || "Primary product"}</p></div>
                  </div>
                  <FourthwallAvailabilityControl productId={productId} product={item} edits={availabilityEdits} disabled={saving}
                    onChange={(edit) => setAvailabilityEdits((current) => stageAvailability(current, edit))} />
                </div>;
              })}
              <div><Button type="button" variant="outline" disabled={saving || !Object.keys(availabilityEdits).length} onClick={async () => {
                setSaving(true);
                try { await saveAvailability(availabilityEdits); setAvailabilityEdits({}); }
                catch (error) { setErrors((previous) => ({ ...previous, save: error instanceof Error ? error.message : "Could not save availability." })); }
                finally { setSaving(false); }
              }}>Save international availability</Button></div>
            </FormSection>
          )}

          {kind === "prints" && isAceoProduct(draft) && (
            <FormSection title="ACEO format">
              <label>
                ACEO size
                <input
                  readOnly
                  value={ACEO_DIMENSION}
                  className={`${field} bg-ink/5`}
                />
                <span className="mt-1 block text-xs text-ink/45">
                  ACEOs use the standard collectible art-card format.
                </span>
              </label>
              <div className="border border-ink/10 bg-sky/10 p-4 text-sm">
                <strong>Original artwork · Painted live · Türkiye only</strong>
                <p className="mt-1 text-ink/55">
                  Free Türkiye delivery. ACEOs do not use print variants or
                  Fourthwall.
                </p>
              </div>
            </FormSection>
          )}
          {kind === "prints" && draft.category === "print" && (
            <FormSection title="Options and pricing">
              {draft.printOptionWarnings?.length > 0 && (
                <div className="md:col-span-2 border border-coral/30 bg-coral/5 p-4 text-sm text-coral">
                  <strong>Measurement review needed</strong>
                  {draft.printOptionWarnings.map((warning: string) => (
                    <p key={warning} className="mt-1">
                      {warning}
                    </p>
                  ))}
                </div>
              )}
              <div className="md:col-span-2 space-y-3">
                <p className="text-sm font-semibold">Available sizes</p>
                <p className="text-sm font-normal text-ink/50">
                  Add the sizes customers can order. The first available size
                  uses the base print price.
                </p>
                {(draft.printOptions?.sizes || []).map(
                  (size: any, index: number) => (
                    <div
                      key={size.id}
                      className="grid gap-3 border-t border-ink/10 py-4 sm:grid-cols-2 lg:grid-cols-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 sm:col-span-2 lg:col-span-4">
                        <strong>
                          {size.isBaseSize ? "Base size" : `Size ${index + 1}`}
                        </strong>
                        {size.isBaseSize && (
                          <span className="text-xs font-semibold text-coral">
                            Included in base price
                          </span>
                        )}
                      </div>
                      <label>
                        Size name
                        <input
                          ref={
                            index === draft.printOptions.sizes.length - 1
                              ? newSizeRef
                              : undefined
                          }
                          value={size.label}
                          onChange={(e) =>
                            changeSize(index, { label: e.target.value })
                          }
                          className={field}
                        />
                      </label>
                      <label>
                        Width (cm)
                        <input
                          type="number"
                          value={size.widthCm || ""}
                          onChange={(e) =>
                            changeSize(index, {
                              widthCm: Number(e.target.value),
                            })
                          }
                          className={field}
                        />
                      </label>
                      <label>
                        Height (cm)
                        <input
                          type="number"
                          value={size.heightCm || ""}
                          onChange={(e) =>
                            changeSize(index, {
                              heightCm: Number(e.target.value),
                            })
                          }
                          className={field}
                        />
                      </label>
                      <label>
                        Size price difference in TRY
                        <div className="relative">
                          <span className="absolute left-3 top-3">+₺</span>
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            disabled={size.isBaseSize}
                            value={centsToUsd(size.additionalPriceUsdCents)}
                            onChange={(e) =>
                              changeSize(index, {
                                additionalPriceUsdCents: usdToCents(
                                  e.target.value,
                                ),
                              })
                            }
                            className={`${field} pl-8 disabled:bg-ink/5`}
                          />
                        </div>
                        <span className="mt-1 block text-xs font-normal text-ink/45">
                          This amount is added to the base print price.
                        </span>
                      </label>
                      <label className="flex min-h-11 items-center gap-2">
                        <input
                          type="checkbox"
                          checked={size.available}
                          onChange={(e) =>
                            changeSize(index, { available: e.target.checked })
                          }
                        />
                        Available
                      </label>
                      <div className="sm:col-span-2 lg:col-span-3 flex justify-end gap-1">
                        <IconButton
                          label="Move up"
                          disabled={!index}
                          onClick={() => moveSize(index, -1)}
                        >
                          <ArrowUp size={16} />
                        </IconButton>
                        <IconButton
                          label="Move down"
                          disabled={
                            index === draft.printOptions.sizes.length - 1
                          }
                          onClick={() => moveSize(index, 1)}
                        >
                          <ArrowDown size={16} />
                        </IconButton>
                        <IconButton
                          label="Duplicate"
                          onClick={() =>
                            setSizes([
                              ...draft.printOptions.sizes.slice(0, index + 1),
                              {
                                ...size,
                                id: crypto.randomUUID(),
                                isBaseSize: false,
                              },
                              ...draft.printOptions.sizes.slice(index + 1),
                            ])
                          }
                        >
                          <Copy size={16} />
                        </IconButton>
                        <IconButton
                          label="Remove"
                          disabled={draft.printOptions.sizes.length === 1}
                          onClick={() =>
                            setSizes(
                              draft.printOptions.sizes.filter(
                                (_: any, i: number) => i !== index,
                              ),
                            )
                          }
                        >
                          <Trash2 size={16} />
                        </IconButton>
                      </div>
                    </div>
                  ),
                )}
                <button
                  type="button"
                  className="button-secondary"
                  onClick={() => {
                    setSizes([
                      ...(draft.printOptions?.sizes || []),
                      {
                        id: crypto.randomUUID(),
                        label: "",
                        additionalPriceUsdCents: 0,
                        available: true,
                        isBaseSize: false,
                        displayOrder:
                          (draft.printOptions?.sizes?.length || 0) + 1,
                      },
                    ]);
                    requestAnimationFrame(() => newSizeRef.current?.focus());
                  }}
                >
                  Add another size
                </button>
              </div>
              <div className="md:col-span-2 border-t border-ink/10 pt-5">
                <h3 className="font-semibold">Framing</h3>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <label className="flex min-h-20 items-center gap-3 border border-ink/10 p-4">
                    <input
                      type="checkbox"
                      checked={draft.printOptions?.framing?.unframedAvailable}
                      onChange={(e) =>
                        update({
                          printOptions: {
                            ...draft.printOptions,
                            framing: {
                              ...draft.printOptions.framing,
                              unframedAvailable: e.target.checked,
                            },
                          },
                        })
                      }
                    />
                    <span>
                      <strong className="block">Unframed</strong>
                      <span className="text-xs font-normal text-ink/50">
                        Print only, packed flat.
                      </span>
                    </span>
                  </label>
                  <label className="flex min-h-20 items-center gap-3 border border-ink/10 p-4">
                    <input
                      type="checkbox"
                      checked={draft.printOptions?.framing?.framedAvailable}
                      onChange={(e) =>
                        update({
                          printOptions: {
                            ...draft.printOptions,
                            framing: {
                              ...draft.printOptions.framing,
                              framedAvailable: e.target.checked,
                            },
                          },
                        })
                      }
                    />
                    <span>
                      <strong className="block">Framed</strong>
                      <span className="text-xs font-normal text-ink/50">
                        Prepared in a frame before delivery.
                      </span>
                    </span>
                  </label>
                </div>
                <fieldset className="mt-4 max-w-xl">
                  <legend className="text-sm font-semibold">
                    Default finish
                  </legend>
                  <div className="mt-2 flex flex-wrap gap-4 text-sm">
                    {draft.printOptions?.framing?.unframedAvailable && (
                      <label className="flex min-h-11 items-center gap-2">
                        <input
                          type="radio"
                          name="default-finish"
                          checked={
                            (draft.printOptions.framing.defaultFinish ||
                              "unframed") === "unframed"
                          }
                          onChange={() =>
                            changeFraming({ defaultFinish: "unframed" })
                          }
                        />
                        Unframed
                      </label>
                    )}
                    {draft.printOptions?.framing?.framedAvailable && (
                      <label className="flex min-h-11 items-center gap-2">
                        <input
                          type="radio"
                          name="default-finish"
                          checked={
                            draft.printOptions.framing.defaultFinish ===
                            "framed"
                          }
                          onChange={() =>
                            changeFraming({ defaultFinish: "framed" })
                          }
                        />
                        Framed
                      </label>
                    )}
                  </div>
                </fieldset>
                {draft.printOptions?.framing?.unframedAvailable && (
                  <label className="mt-4 block max-w-sm">
                    Unframed price difference
                    <div className="relative">
                      <span className="absolute left-3 top-3">₺</span>
                      <input
                        readOnly
                        value="0.00"
                        className={`${field} bg-ink/5 pl-8`}
                      />
                    </div>
                  </label>
                )}
                {draft.printOptions?.framing?.framedAvailable && (
                  <label className="mt-4 block max-w-sm">
                    Frame price difference in TRY
                    <div className="relative">
                      <span className="absolute left-3 top-3">+₺</span>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={centsToUsd(
                          draft.printOptions?.framing
                            ?.frameAdditionalPriceUsdCents || 0,
                        )}
                        onChange={(e) =>
                          update({
                            printOptions: {
                              ...draft.printOptions,
                              framing: {
                                ...draft.printOptions.framing,
                                frameAdditionalPriceUsdCents: usdToCents(
                                  e.target.value,
                                ),
                              },
                            },
                          })
                        }
                        className={`${field} pl-8`}
                      />
                    </div>
                    <span className="mt-1 block text-xs font-normal text-ink/45">
                      This amount is added after the selected size price
                      difference.
                    </span>
                  </label>
                )}
              </div>
              <div className="md:col-span-2 border-t border-ink/10 pt-5">
                <h3 className="font-semibold">Customer price preview</h3>
                <div className="mt-3 divide-y divide-ink/10 border-y border-ink/10">
                  {(draft.printOptions?.sizes || [])
                    .filter((size: any) => size.available)
                    .map((size: any) => (
                      <div
                        key={size.id}
                        className="grid gap-2 py-3 text-sm sm:grid-cols-[1fr_auto_auto] sm:gap-8"
                      >
                        <strong>{size.label || "Unnamed size"}</strong>
                        {draft.printOptions.framing.unframedAvailable && (
                          <span>
                            Unframed:{" "}
                            <b>
                              {formatTry(
                                calculatePrintPrice({
                                  basePriceCents: draft.priceUsdCents,
                                  sizePriceDifferenceCents:
                                    size.additionalPriceUsdCents,
                                  finishPriceDifferenceCents: 0,
                                }).unitPriceCents,
                              )}
                            </b>
                          </span>
                        )}
                        {draft.printOptions.framing.framedAvailable && (
                          <span>
                            Framed:{" "}
                            <b>
                              {formatTry(
                                calculatePrintPrice({
                                  basePriceCents: draft.priceUsdCents,
                                  sizePriceDifferenceCents:
                                    size.additionalPriceUsdCents,
                                  finishPriceDifferenceCents:
                                    draft.printOptions.framing
                                      .frameAdditionalPriceUsdCents,
                                }).unitPriceCents,
                              )}
                            </b>
                          </span>
                        )}
                      </div>
                    ))}
                </div>
              </div>
              {errors.options && <ErrorText>{errors.options}</ErrorText>}
            </FormSection>
          )}
          {kind === "prints" && draft.category === "tshirt" && (
            <FormSection title="T-shirt colors">
              <p className="mb-4 text-sm text-ink/55">
                Configured colors appear on the product page. Turn availability
                off to keep a color visible but prevent selection.
              </p>
              {(
                [
                  { id: "black", name: "Black", hex: "#171717" },
                  { id: "white", name: "White", hex: "#ffffff" },
                ] as const
              ).map((choice) => {
                const configured = normalizeTshirtColors(draft.tshirtOptions);
                const color = configured.find((item) => item.id === choice.id);
                return (
                  <div
                    key={choice.id}
                    className="mb-3 flex flex-wrap items-center gap-4 border border-ink/10 p-3"
                  >
                    <label className="flex min-w-32 items-center gap-2 font-semibold">
                      <input
                        type="checkbox"
                        checked={Boolean(color)}
                        onChange={(event) => {
                          const next = event.target.checked
                            ? [...configured, { ...choice, available: true }]
                            : configured.filter(
                                (item) => item.id !== choice.id,
                              );
                          update({
                            tshirtOptions: {
                              availableColors: next.map((item) => item.id),
                              colors: next,
                            },
                          });
                        }}
                      />
                      <span
                        className="h-5 w-5 rounded-full border border-ink/30"
                        style={{ backgroundColor: choice.hex }}
                        aria-hidden="true"
                      />
                      {choice.name}
                    </label>
                    {color && (
                      <label className="flex items-center gap-2 text-sm">
                        <input
                          type="checkbox"
                          checked={color.available}
                          onChange={(event) => {
                            const next = configured.map((item) =>
                              item.id === choice.id
                                ? { ...item, available: event.target.checked }
                                : item,
                            );
                            update({
                              tshirtOptions: {
                                availableColors: next.map((item) => item.id),
                                colors: next,
                              },
                            });
                          }}
                        />
                        Available
                      </label>
                    )}
                  </div>
                );
              })}
              {errors.options && <ErrorText>{errors.options}</ErrorText>}
            </FormSection>
          )}
          {kind === "prints" && draft.category === "mug" && (
            <div className="border border-ink/10 bg-paper p-5">
              <strong>Color: White</strong>
              <p className="mt-1 text-sm text-ink/55">
                Mugs currently use one fixed color.
              </p>
            </div>
          )}
          {kind === "prints" && draft.category === "sticker" && (
            <FormSection title="Sticker details">
              <label>
                Format description
                <input
                  value={draft.stickerOptions?.formatDescription || ""}
                  onChange={(e) =>
                    update({
                      stickerOptions: { formatDescription: e.target.value },
                    })
                  }
                  className={field}
                />
              </label>
              <label>
                Approximate dimensions{" "}
                <span className="font-normal text-ink/45">(optional)</span>
                <input
                  value={draft.stickerOptions?.approximateDimensions || ""}
                  onChange={(e) =>
                    update({
                      stickerOptions: {
                        ...draft.stickerOptions,
                        approximateDimensions: e.target.value,
                      },
                    })
                  }
                  className={field}
                />
              </label>
            </FormSection>
          )}
          {kind === "originals" && !isMail && (
            <FormSection title="Sales channels">
              {settings.printProducts.some((print) => print.originalArtworkId === draft.id) && <>
                <label>Price currency<select className={field} value={draft.priceCurrency || "USD"} onChange={(event) => update({ priceCurrency: event.target.value as "TRY" | "USD" })}><option value="TRY">TRY</option><option value="USD">USD (existing originals)</option></select></label>
                <label>Original medium<input className={field} value={draft.originalMedium || ""} onChange={(event) => update({ originalMedium: event.target.value })} /></label>
              </>}
              <label className="flex min-h-11 items-center gap-3">
                <input
                  type="checkbox"
                  checked={draft.availableInTurkiye !== false}
                  onChange={(e) =>
                    update({ availableInTurkiye: e.target.checked })
                  }
                />
                Available in Türkiye Shop
                <span className="block text-xs font-normal text-ink/50">
                  Free shipping
                </span>
              </label>
              <label className="flex min-h-11 items-center gap-3">
                <input
                  type="checkbox"
                  checked={draft.availableInternationally !== false}
                  onChange={(e) =>
                    update({ availableInternationally: e.target.checked })
                  }
                />
                Available in International Shop
                <span className="block text-xs font-normal text-ink/50">
                  Shipping quoted separately
                </span>
              </label>
            </FormSection>
          )}
          {kind === "prints" && !isMail && (
            <div className="border border-ink/10 bg-paper p-5 text-sm">
              <strong>
                {isAceoProduct(draft)
                  ? "ACEO original"
                  : "Türkiye Shop product"}
              </strong>
              <p className="mt-1 text-ink/55">
                {isAceoProduct(draft)
                  ? "One-of-one ACEO originals are sold directly in Türkiye. Shipping is 50 TL and free from 1,500 TL."
                  : "Local signed prints are available only through the Türkiye shop."}
              </p>
            </div>
          )}
          {kind === "prints" && !isNew && draft.useFourthwallPresentation && draft.category === "print" && (
            <details>
              <summary>Additional Fourthwall sizes and formats</summary>
              <FourthwallProductConnection product={draft as ManagedProduct} onChange={update} />
            </details>
          )}
          {!isMail && !isAceoProduct(draft) && !(kind === "prints" && (isNew || draft.useFourthwallPresentation)) && (
            <FourthwallProductConnection
              product={draft as ManagedProduct}
              onChange={update}
            />
          )}
          {errors.fourthwall && (
            <p role="alert" className="text-sm font-semibold text-warning">
              {errors.fourthwall}
            </p>
          )}
          {isMail && (
            <div className="border border-ink/10 bg-paper p-5 text-sm">
              <strong>Türkiye Shop only</strong>
              <p className="mt-1 text-ink/55">
                Mystery Mail is not available in the International shop.
              </p>
            </div>
          )}
          </TabsContent>
        </Tabs>
        <aside className="h-fit border border-ink/10 bg-paper p-5 xl:sticky xl:top-24">
          <p className="text-xs font-bold uppercase tracking-wider text-ink/45">
            Publishing
          </p>
          <label className="mt-4 block">
            Status
            <select
              value={draft.status || "draft"}
              onChange={(e) =>
                update({
                  status:
                    kind === "originals"
                      ? (e.target.value as OriginalStatus)
                      : e.target.value,
                })
              }
              className={field}
            >
              {kind === "originals" ? (
                <>
                  <option value="available">Available</option>
                  <option value="sold">Sold</option>
                  <option value="reserved">Reserved</option>
                  <option value="unavailable">Unavailable</option>
                  <option value="draft">Draft</option>
                  <option value="archived">Archived</option>
                </>
              ) : isMail ? (
                <>
                  <option value="draft">Draft</option>
                  <option value="published">Published</option>
                  <option value="sold_out">Sold out</option>
                  <option value="archived">Archived</option>
                </>
              ) : (
                <>
                  <option value="draft">Draft</option>
                  <option value="published">Published</option>
                  <option value="sold_out">Sold out</option>
                  <option value="archived">Archived</option>
                </>
              )}
            </select>
            {isMail && (
              <span className="mt-2 block text-xs leading-relaxed text-ink/50">
                {
                  {
                    draft:
                      "Private work in progress. Visitors cannot see this edition.",
                    published:
                      "Visible and orderable while inventory and the ordering window remain valid.",
                    sold_out:
                      "Visible, but ordering is disabled because the edition sold out.",
                    archived:
                      "Kept in admin history and not used as the active public edition.",
                  }[draft.status as string]
                }
              </span>
            )}
            {!isMail && kind !== "originals" && (
              <span className="mt-2 block text-xs leading-relaxed text-ink/50">
                {
                  {
                    draft: "Visible only in admin.",
                    published: "Visible in the shop and available to order.",
                    sold_out: "Visible in the shop with ordering disabled.",
                    archived: "Hidden from the shop and kept in admin history.",
                  }[draft.status as string]
                }
              </span>
            )}
            {kind === "originals" && (
              <span className="mt-2 block text-xs leading-relaxed text-ink/50">
                {
                  {
                    reserved: "Reserved and unavailable for purchase.",
                    unavailable: "Unavailable for purchase.",
                    available: "Visible in the shop and available to order.",
                    sold: "Visible in the shop with ordering disabled.",
                    draft: "Visible only in admin.",
                    archived: "Hidden from the shop and kept in admin history.",
                  }[draft.status as OriginalStatus]
                }
              </span>
            )}
          </label>
          <label className="mt-4 flex min-h-11 items-center gap-3">
            <input
              type="checkbox"
              checked={Boolean(draft.featured)}
              onChange={(e) => update({ featured: e.target.checked })}
            />
            Featured
          </label>
          <div className="mt-6 grid gap-2">
            <button
              type="button"
              onClick={() => persist(false)}
              disabled={saving || (!isNew && !dirty)}
              className="button-secondary gap-2"
            >
              <Save size={16} />
              {saving
                ? kind === "originals"
                  ? "Updating…"
                  : "Saving…"
                : kind === "originals"
                  ? "Update original"
                  : "Save changes"}
            </button>
            <button
              type="button"
              onClick={() => persist(isNew)}
              disabled={saving}
              className="button-primary"
            >
              {saving
                ? "Saving…"
                : existing
                  ? "Update product"
                  : "Publish product"}
            </button>
            <a
              href={
                isMail
                  ? "/shop/turkiye/mystery-mail"
                  : kind === "prints"
                    ? "/shop/turkiye/prints"
                    : "/shop/turkiye/originals"
              }
              className="button-secondary text-center"
            >
              Preview
            </a>
            <button
              onClick={() => navigate(`/admin/${kind}`)}
              className="min-h-11 text-sm font-semibold underline"
            >
              Cancel
            </button>
            {!isNew && (
              <button
                type="button"
                onClick={() => {
                  productRepository.update(kind, id, { status: "archived" });
                  navigate(`/admin/${kind}`);
                }}
                className="min-h-11 text-sm font-semibold text-coral underline"
              >
                Archive product
              </button>
            )}
          </div>
          {Object.entries(errors).map(([fieldName, detail]) =>
            detail && <ErrorText key={fieldName}>{detail}</ErrorText>,
          )}
          <p aria-live="polite" className="mt-4 text-xs text-ink/50">
            {saving
              ? "Saving…"
              : dirty
                ? "Unsaved changes"
                : savedAt
                  ? `${isNew ? "Product created successfully." : "Product updated successfully."} Saved ${new Date(savedAt).toLocaleTimeString()}`
                  : "Not saved yet"}
          </p>
        </aside>
      </div>
    </AdminLayout>
  );
}
function FormSection({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <Card>
      <CardHeader className="px-4 pb-0"><CardTitle>{title}</CardTitle></CardHeader>
      <CardContent className="grid gap-4 px-4 md:grid-cols-2">
        {children}
      </CardContent>
    </Card>
  );
}
function ErrorText({ children }: { children: React.ReactNode }) {
  return (
    <span role="alert" className="mt-1 block text-xs font-semibold text-coral">
      {children}
    </span>
  );
}
function IconButton({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className="flex h-11 w-11 items-center justify-center border border-ink/15 disabled:opacity-30"
    >
      {children}
    </button>
  );
}
