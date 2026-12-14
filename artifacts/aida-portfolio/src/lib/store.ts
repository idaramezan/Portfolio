import { assetImages } from "@/lib/assets";
import { trackAnalytics } from "@/lib/analytics";
import {
  ACEO_DIMENSION,
  calculatePrintPrice,
  formatPrintSize,
  getFinishPriceDifference,
  normalizePrintOptions,
  normalizeTshirtColors,
  isAceoProduct,
} from "@/lib/turkiye-products";
import type {
  PrintFraming,
  PrintProductOptions,
  TshirtColor,
  TshirtProductOptions,
  TurkeyProductCategory,
} from "@/lib/turkiye-products";
import {
  isPurchasable,
  normalizeOriginalStatus,
  normalizeProductStatus,
  type OriginalStatus,
  type ProductStatus,
} from "@/lib/product-status";
import {
  normalizeArtworkSurface,
  type ArtworkSurface,
} from "@/lib/artwork-surface";
import type { CurrencyCode } from "@/lib/market";
import { calculateProductSale } from "@/lib/product-sale";

export interface PricingMigrationAudit {
  previousAmountMinor: number;
  previousCurrency: CurrencyCode;
  appliedConversionRate: number;
  conversionDate: string;
  newAmountMinor: number;
}
export interface ProductSale {
  enabled: boolean;
  percentage: number;
  startsAt?: string;
  endsAt?: string;
  allowDiscountCodes: boolean;
}

export type ProductCategory = "Prints" | "T-shirts" | "Mugs" | "Stickers";
export type ProductKind =
  | "original"
  | "aceo"
  | "print"
  | "custom-palette"
  | "ready-palette"
  | "mail-club"
  | "product";

export interface ReadyMadePalette {
  id: string;
  slug: string;
  internalName: string;
  name: string;
  nameTr?: string;
  description: string;
  descriptionTr?: string;
  colors: string;
  note?: string;
  imageUrl: string;
  altText: string;
  priceMinor: number;
  stock: number;
  status: "draft" | "available" | "sold" | "archived";
  createdAt: string;
  publishedAt?: string;
  sale?: ProductSale;
}

export type CustomPaletteTypeId = "resin" | "stone";
export interface CustomPaletteTypeOption {
  id: CustomPaletteTypeId;
  enabled: boolean;
  nameEn: string;
  nameTr: string;
  descriptionEn: string;
  descriptionTr: string;
}
export interface PaletteColorOption {
  id: string;
  paletteType: CustomPaletteTypeId;
  nameEn: string;
  nameTr: string;
  hex: string;
  enabled: boolean;
  displayOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface MailClubEdition {
  id: string;
  slug: string;
  internalName: string;
  title: string;
  titleTr?: string;
  monthYear: string;
  description: string;
  descriptionTr?: string;
  coverImage: string;
  altText: string;
  altTextTr?: string;
  priceMinor: number;
  stock: number;
  enabled: boolean;
  status: "draft" | "published" | "sold_out" | "archived";
  current: boolean;
  availabilityStart?: string;
  availabilityEnd?: string;
  timezone?: string;
  createdAt: string;
  publishedAt?: string;
  sale?: ProductSale;
}

export interface ArtCollection {
  id: string;
  title: string;
  slug: string;
  eyebrow: string;
  shortDescription: string;
  story: string;
  heroImage: string;
  mobileHeroImage?: string;
  status: "current" | "active" | "archived" | "draft";
  featuredOnHomepage: boolean;
  visibleOnPaintingsPage: boolean;
  ctaLabel?: string;
  displayOrder: number;
  launchDate?: string;
  endDate?: string;
  countdownEnabled: boolean;
  artworkIds: string[];
  seoTitle?: string;
  seoDescription?: string;
}

export interface ArtEra {
  id: string;
  title: string;
  slug: string;
  eyebrow: string;
  shortDescription: string;
  story: string;
  heroImage: string;
  storyImage?: string;
  status: "draft" | "published" | "archived";
  featuredOnHomepage: boolean;
  displayOrder: number;
  printIds: string[];
}

export type EditionUnitStatus = "available" | "reserved" | "sold" | "disabled";
export interface LimitedEditionUnit {
  editionNumber: number;
  fourthwallProductId: string;
  status: EditionUnitStatus;
}
export interface LimitedEditionGroup {
  id: string;
  /** Existing website print referenced by this release overlay. */
  productId?: string;
  editionEnabled?: boolean;
  title: string;
  slug: string;
  description: string;
  story: string;
  image: string;
  galleryImages: string[];
  editionSize: number;
  releaseStart: string;
  releaseEnd: string;
  status: "draft" | "scheduled" | "active" | "closed" | "archived";
  homepageFeatured: boolean;
  homepageOrder: number;
  priceLabel?: string;
  homepageTitleOverride?: string;
  homepageStoryOverride?: string;
  homepageImageOverride?: string;
  homepageImageFocalPoint?: string;
  homepageCtaLabel?: string;
  units: LimitedEditionUnit[];
}
export interface WeeklyLimitedCollection {
  id: string;
  title: string;
  slug: string;
  heroImage: string;
  shortDescription: string;
  startAt: string;
  endAt: string;
  status: "draft" | "scheduled" | "active" | "closed" | "archived";
  editionGroupIds: string[];
  displayOrder: number;
}

export interface HomepageContent {
  source: HomepageSourceSettings;
  hero: {
    image: string;
    eyebrow: string;
    headline: string;
    supportingText: string;
    primaryCtaText: string;
    primaryCtaUrl: string;
    secondaryCtaText: string;
    secondaryCtaUrl: string;
  };
  paintingPath: { image: string; heading: string; description: string };
  movingPath: {
    image: string;
    previewVideo?: string;
    heading: string;
    description: string;
  };
  currentCollectionId: string;
  secondCollectionId: string;
  featuredMovingProjectId?: string;
  featuredMovingCover?: string;
  featuredOriginalIds: string[];
  featuredPrintIds: string[];
  featuredOriginalId?: string;
  supportingOriginalIds?: string[];
  featuredPrintId?: string;
  supportingPrintIds?: string[];
  studioLetter: {
    heading: string;
    body: string;
    excerpt: string;
    image?: string;
    cta: string;
  };
  about: {
    portrait: string;
    eyebrow: string;
    headline: string;
    paragraph: string;
    cta: string;
    ctaUrl: string;
  };
}

export type HomepagePage =
  "paintings" | "originals" | "prints" | "moving-image";

export interface HomepageSourceSettings {
  mode: "default" | "page";
  page: HomepagePage;
  scheduleEnabled: boolean;
  startAt: string;
  endAt: string;
}

export interface MovingImageProject {
  id: string;
  title: string;
  slug: string;
  client?: string;
  artistName?: string;
  year: number;
  role: string;
  projectType: "Music Video" | "Animation" | "Visual" | "Personal Project";
  shortDescription: string;
  story: string;
  thumbnail: string;
  videoUrl: string;
  previewUrl?: string;
  stillImages: string[];
  externalUrl?: string;
  credits?: string;
  featured: boolean;
  displayOrder: number;
  status: "published" | "draft";
  seoTitle?: string;
  seoDescription?: string;
  mediaType?: "GIF" | "Uploaded Video" | "YouTube" | "External Video";
  primaryMedia?: string;
  category?: string;
}

export interface MovingImagePageSettings {
  heroEyebrow: string;
  heroTitle: string;
  heroDescription: string;
  heroBackgroundMedia: string;
  heroFallbackImage: string;
  primaryCtaLabel: string;
  archiveHeading: string;
  commissionHeading: string;
  commissionDescription: string;
  featuredBackgroundMedia: string;
}

export type FourthwallVariantType = "poster" | "framed" | (string & {});

export interface ProductFourthwallVariant {
  id: string;
  fourthwallProductId: string;
  fourthwallProductUrl?: string;
  variantType: FourthwallVariantType;
  /** Website-facing size. The linked Fourthwall product remains the commerce source. */
  sizeLabel?: string;
  label: string;
  sortOrder: number;
  isDefault: boolean;
  enabled: boolean;
}

export interface ManagedProduct {
  originalArtworkId?: string;
  offerOriginalArtwork?: boolean;
  showOriginalArtwork?: boolean;
  originalMedium?: string;
  releasePreview?: boolean;
  id: string;
  kind: "print" | "original";
  name: string;
  description: string;
  fullDescription?: string;
  imageUrl: string;
  priceUsdCents: number;
  priceCurrency?: CurrencyCode;
  priceMinor?: number;
  pricingMigration?: PricingMigrationAudit;
  pricingMigrationReviewed?: boolean;
  available: boolean;
  maxPerUser: number;
  dimension: string;
  artworkSurface?: ArtworkSurface;
  printType?: "T-shirt" | "Mug" | "Print" | "Sticker";
  slug?: string;
  status: ProductStatus | OriginalStatus;
  featured?: boolean;
  updatedAt?: string;
  altText?: string;
  availableInTurkiye?: boolean;
  availableInternationally?: boolean;
  category?: TurkeyProductCategory;
  galleryImages?: string[];
  galleryImagesTurkiye?: string[];
  galleryImagesInternational?: string[];
  inventory?: number;
  displayOrder?: number;
  freeShippingInTurkiye?: boolean;
  printOptions?: PrintProductOptions;
  tshirtOptions?: TshirtProductOptions;
  mugOptions?: { color: "white" };
  stickerOptions?: {
    formatDescription?: string;
    approximateDimensions?: string;
  };
  printOptionWarnings?: string[];
  fourthwallProductId?: string;
  useFourthwallPresentation?: boolean;
  fourthwallProductUrl?: string;
  fourthwallLinkType?: "exact" | "edition" | "related";
  fourthwallVariantGroupEnabled?: boolean;
  fourthwallDefaultFormat?: FourthwallVariantType;
  fourthwallVariants?: ProductFourthwallVariant[];
  paintedLive?: boolean;
  createdAt?: string;
  sale?: ProductSale;
  collectionId?: string;
  year?: number;
  story?: string;
  inspiredBySong?: string;
}

export type ShoppingRegion = "TR" | "INTERNATIONAL";

export interface StudioMailPackage {
  id: string;
  slug: string;
  title: string;
  titleTr?: string;
  theme: string;
  shortDescription: string;
  shortDescriptionTr?: string;
  fullDescription: string;
  coverImage: string;
  galleryImages: string[];
  contents: string[];
  priceUsdCents: number;
  priceCurrency?: "TRY";
  priceMinor?: number;
  pricingMigration?: PricingMigrationAudit;
  pricingMigrationReviewed?: boolean;
  inventory: number;
  lowStockThreshold: number;
  showExactInventory: boolean;
  status: ProductStatus;
  featured: boolean;
  displayOrder: number;
  shippingCountries: ["TR"];
  shippingNote: string;
  dispatchTime?: string;
  expiresAt?: string;
  timezone?: string;
  vagueSubtitle?: string;
  maximumQuantity?: number;
  includesExclusivePrint?: true;
  includesStickers?: true;
  mysteryItemsNote?: string;
}

export interface WhatsAppSettings {
  enabled: boolean;
  number: string;
  greeting: string;
  referencePrefix: string;
  shippingNote: string;
}

export interface ShopSettings {
  fourthwallClassifications?: Record<string, import("./fourthwall-admin").FourthwallAdminType>;
  whatsapp: WhatsAppSettings;
  printProducts: ManagedProduct[];
  originalProducts: ManagedProduct[];
  studioMailPackages: StudioMailPackage[];
  mysteryMail: MysteryMailSettings;
  paletteSettings: {
    enabled: boolean;
    priceMinor: number;
    coverImage: string;
    types: CustomPaletteTypeOption[];
    colors: PaletteColorOption[];
    sale?: ProductSale;
  };
  readyMadePalettes: ReadyMadePalette[];
  mailClubEnabled: boolean;
  mailClubEditions: MailClubEdition[];
  artCollections: ArtCollection[];
  artEras: ArtEra[];
  movingImageProjects: MovingImageProject[];
  animationGalleryMedia: string[];
  illustrationGalleryMedia: string[];
  movingImagePage: MovingImagePageSettings;
  limitedEditionGroups: LimitedEditionGroup[];
  weeklyLimitedCollections: WeeklyLimitedCollection[];
  homepageContent: HomepageContent;
  animationMerchProductIds: string[];
  siteLinks: {
    instagramUrl: string;
    tiktokUrl: string;
    twitchUrl: string;
    kickUrl: string;
    discordUrl: string;
    youtubeUrl: string;
    instagramHandle: string;
    tiktokHandle: string;
    youtubeLabel: string;
    linkHubEnabled: boolean;
    linkHubDescription: string;
  };
}

export interface MysteryMailEmptyState {
  eyebrow?: string;
  heading?: string;
  description?: string;
  supportingLine?: string;
  primaryCtaLabel?: string;
  primaryCtaUrl?: string;
}

export interface MysteryMailSettings {
  storefrontMode: "active-edition" | "not-available-yet";
  activeEditionId?: string;
  emptyState?: MysteryMailEmptyState;
}

export const DEFAULT_MYSTERY_MAIL_EMPTY_STATE: Required<MysteryMailEmptyState> =
  {
    eyebrow: "MYSTERY MAIL · BETWEEN EDITIONS",
    heading: "Something new is taking shape.",
    description:
      "There is no Mystery Mail available at the moment. The next sealed edition will appear when a new idea is ready to leave Aida’s studio.",
    supportingLine:
      "Each edition is released for a limited time and created only once.",
    primaryCtaLabel: "Explore the Türkiye Shop",
    primaryCtaUrl: "/shop/turkiye",
  };

export interface CartItem {
  id: string;
  productId?: string;
  kind: ProductKind;
  title: string;
  subtitle?: string;
  imageUrl?: string;
  productOrigin?: "local" | "fourthwall";
  market?: "turkiye" | "international";
  priceUsdCents: number;
  canonicalCurrency?: CurrencyCode;
  canonicalPriceMinor?: number;
  displayCurrency?: CurrencyCode;
  convertedUnitPriceMinor?: number;
  appliedExchangeRate?: number;
  exchangeRateDate?: string;
  quantity: number;
  maxQuantity?: number;
  artworkId?: string;
  artworkTitle?: string;
  category?: ProductCategory;
  sizeLabel?: string;
  shippingRestriction?: string;
  configurationKey?: string;
  printConfiguration?: {
    sizeId: string;
    sizeLabel: string;
    sizeSecondaryLabel?: string;
    framing: PrintFraming;
    basePriceUsdCents: number;
    sizeDifferenceUsdCents: number;
    frameDifferenceUsdCents: number;
    finalUnitPriceUsdCents: number;
    lineTotalUsdCents?: number;
  };
  calculatedUnitPriceUsdCents?: number;
  calculatedLineTotalUsdCents?: number;
  selectedSizeId?: string;
  selectedFinishId?: PrintFraming;
  selectedColor?: TshirtColor | "white";
  selectedColorName?: string;
  expiresAt?: string;
  metadata?: {
    paletteNotes?: string;
    tikTokUsername?: string;
    editionTitle?: string;
    editionMonth?: string;
    paletteType?: CustomPaletteTypeId;
    paletteTypeName?: string;
    colorSelectionMode?: "preselected" | "live";
    selectedColorIds?: string[];
    selectedColorNames?: string[];
    customerNote?: string;
    limitedCollectionId?: string;
    limitedEditionId?: string;
    editionSize?: number;
  };
  priceChanged?: boolean;
}

export function getCartItemDisplayName(
  item: Pick<CartItem, "kind" | "title" | "metadata">,
) {
  const configured = item.title?.trim() || item.metadata?.editionTitle?.trim();
  if (configured) return configured;
  if (item.kind === "mail-club") return "Mail Club";
  if (item.kind === "custom-palette") return "Custom Palette";
  if (item.kind === "ready-palette") return "Watercolour Palette";
  if (item.kind === "original") return "Original Artwork";
  if (item.kind === "aceo") return "ACEO Original";
  if (item.kind === "print") return "Art Print";
  return "Art Product";
}

const SETTINGS_STORAGE_KEY = "aida-shop-settings-v2";
const LEGACY_SETTINGS_KEY = "aida-shop-settings";
const LEGACY_CART_STORAGE_KEY = "aida-shop-cart-v2";
const CART_STORAGE_KEYS: Record<ShoppingRegion, string> = {
  TR: "basket:turkiye",
  INTERNATIONAL: "basket:international",
};
const ACTIVE_REGION_KEY = "aida-active-shop-region";
const ADMIN_DATA_SCHEMA_VERSION = 6;
const SCHEMA_VERSION_KEY = "aida-admin-data-schema-version";
const LEGACY_BACKUP_KEY = "aida-shop-settings-backup-v1";
const STATUS_MIGRATION_BACKUP_KEY =
  "aida-shop-settings-backup-before-status-v3";
const PRINT_PRICING_BACKUP_KEY =
  "aida-shop-settings-backup-before-print-pricing-v4";
const PRINT_PRICING_REPORT_KEY = "aida-print-pricing-migration-report-v4";

export function getDefaultSettings(): ShopSettings {
  return {
    whatsapp: {
      enabled: true,
      number: (import.meta.env.VITE_WHATSAPP_ORDER_NUMBER || "").replace(
        /\D/g,
        "",
      ),
      greeting: "Hello Aida,",
      referencePrefix: "AR",
      shippingNote: "Shipping is not included and will be confirmed directly.",
    },
    paletteSettings: {
      enabled: true,
      priceMinor: 120000,
      coverImage: "/assets/custom-watercolor-palette.jpg",
      types: [
        {
          id: "resin",
          enabled: true,
          nameEn: "Resin",
          nameTr: "Reçine",
          descriptionEn: "Smooth, translucent and full of flowing colour.",
          descriptionTr: "Pürüzsüz, yarı saydam ve akışkan renklerle dolu.",
        },
        {
          id: "stone",
          enabled: true,
          nameEn: "Stone",
          nameTr: "Taş",
          descriptionEn: "Textured, weighty and naturally one of a kind.",
          descriptionTr: "Dokulu, ağırlıklı ve doğal olarak benzersiz.",
        },
      ],
      colors: [
        ["dusty-rose", "Dusty Rose", "Pudra Gülü", "#c98f91"],
        ["sky-blue", "Sky Blue", "Gök Mavisi", "#78bddd"],
        ["sage", "Sage", "Adaçayı", "#9ca98c"],
        ["lavender", "Lavender", "Lavanta", "#a99abd"],
      ].flatMap(([id, nameEn, nameTr, hex], colorIndex) =>
        (["resin", "stone"] as const).map((paletteType, typeIndex) => ({
          id: `${paletteType}-${id}`,
          paletteType,
          nameEn,
          nameTr,
          hex,
          enabled: true,
          displayOrder: colorIndex,
          createdAt: new Date(
            Date.UTC(2026, 0, 1, 0, 0, colorIndex * 2 + typeIndex),
          ).toISOString(),
          updatedAt: new Date(
            Date.UTC(2026, 0, 1, 0, 0, colorIndex * 2 + typeIndex),
          ).toISOString(),
        })),
      ),
    },
    readyMadePalettes: [],
    mailClubEnabled: true,
    mailClubEditions: [
      {
        id: "mail-club-october",
        slug: "october-mail-club",
        internalName: "October Mail Club",
        title: "October Mail Club",
        titleTr: "Ekim Mail Club",
        monthYear: "2026-10",
        description:
          "A small collection of things I made for this month, sent only to the people who choose to keep a piece of it.",
        descriptionTr:
          "Bu ay için hazırladığım küçük bir koleksiyon, ondan bir parça saklamayı seçen insanlara gönderiliyor.",
        coverImage: "/assets/mail-club-october.jpg",
        altText:
          "October Mail Club print, letter, stickers, bookmark and habit tracker",
        priceMinor: 49000,
        stock: 20,
        enabled: true,
        status: "published",
        current: true,
        createdAt: new Date().toISOString(),
        publishedAt: new Date().toISOString(),
      },
    ],
    artCollections: [
      {
        id: "feelings",
        title: "Feelings",
        slug: "feelings",
        eyebrow: "CURRENT BODY OF WORK",
        shortDescription:
          "Paintings for things I could not quite put into words.",
        story:
          "Some feelings arrive before language does. These paintings begin there — with colours, places and fragments that hold what I could not quite put into words.",
        heroImage: "",
        status: "current",
        featuredOnHomepage: true,
        visibleOnPaintingsPage: true,
        ctaLabel: "Enter Feelings",
        displayOrder: 1,
        countdownEnabled: false,
        artworkIds: [],
      },
      {
        id: "flowers",
        title: "Flowers",
        slug: "flowers",
        eyebrow: "FLOWERS, REMEMBERED AND NOTICED",
        shortDescription: "Flowers remembered, noticed and rearranged.",
        story:
          "I rarely remember a flower exactly as it was. What stays is a colour, the bend of a stem, an insect passing through or the feeling of seeing it. These paintings hold flowers as I remember, notice and rearrange them.",
        heroImage: "",
        status: "active",
        featuredOnHomepage: true,
        visibleOnPaintingsPage: true,
        ctaLabel: "Explore Flowers",
        displayOrder: 2,
        countdownEnabled: false,
        artworkIds: [],
      },
    ],
    artEras: [],
    movingImageProjects: [],
    animationGalleryMedia: [],
    illustrationGalleryMedia: [],
    movingImagePage: {
      heroEyebrow: "AEDA · MOVING IMAGE",
      heroTitle: "Stories that move.",
      heroDescription:
        "Animation, music visuals and small moving worlds made by Aida.",
      heroBackgroundMedia: "/assets/moving-image/aeda-moving-world.m4v",
      heroFallbackImage: "/assets/moving-image/aeda-moving-world-poster.png",
      primaryCtaLabel: "View selected work",
      archiveHeading: "Moving image archive",
      commissionHeading: "Commission a moving image.",
      commissionDescription:
        "Music, memory, characters, fragments of a story — tell me what you are making and what you want it to feel like.",
      featuredBackgroundMedia: "",
    },
    limitedEditionGroups: [],
    weeklyLimitedCollections: [],
    homepageContent: {
      source: {
        mode: "default",
        page: "paintings",
        scheduleEnabled: false,
        startAt: "",
        endAt: "",
      },
      hero: {
        image: "",
        eyebrow: "AIDA RAMEZANI",
        headline: "Paintings made from things that stay with me.",
        supportingText:
          "Feelings, flowers, songs and small moments I keep returning to.",
        primaryCtaText: "Explore Paintings",
        primaryCtaUrl: "/paintings",
        secondaryCtaText: "Watch Animation",
        secondaryCtaUrl: "/animation",
      },
      paintingPath: {
        image: "",
        heading: "Paintings",
        description: "Things I couldn’t quite leave behind.",
      },
      movingPath: {
        image: "",
        heading: "Animation",
        description: "Stories that needed time, sound and movement.",
      },
      currentCollectionId: "feelings",
      secondCollectionId: "flowers",
      featuredOriginalIds: [],
      featuredPrintIds: [],
      studioLetter: {
        heading: "Things I don’t always put on the website.",
        body: "Stories behind the paintings, works in progress, new releases, and occasional pieces of life I feel like sharing.",
        excerpt:
          "It started on a warm afternoon when I was going to Beşiktaş...",
        cta: "Send me the Studio Letter",
      },
      about: {
        portrait: "",
        eyebrow: "ABOUT AIDA",
        headline: "I paint what stays with me.",
        paragraph:
          "I move between painting and animation. Sometimes an idea becomes an image; sometimes it needs movement, music and time.",
        cta: "More about Aida",
        ctaUrl: "/about",
      },
    },
    animationMerchProductIds: [],
    printProducts: [
      {
        id: "print-1",
        kind: "print",
        name: "Signed Studio Print",
        description: "A signed studio print, packed flat with care.",
        imageUrl: assetImages[4],
        priceUsdCents: 90000,
        priceCurrency: "TRY",
        priceMinor: 90000,
        available: true,
        status: "published",
        maxPerUser: 5,
        dimension: "8 × 10 in",
        printType: "Print",
        category: "print",
        slug: "signed-studio-print",
        galleryImages: [],
        displayOrder: 1,
        freeShippingInTurkiye: false,
        printOptions: {
          sizes: [
            {
              id: "standard",
              label: "8 × 10 in",
              additionalPriceUsdCents: 0,
              available: true,
              isBaseSize: true,
              displayOrder: 1,
            },
          ],
          framing: {
            unframedAvailable: true,
            framedAvailable: false,
            defaultFinish: "unframed",
            frameAdditionalPriceUsdCents: 0,
          },
        },
      },
    ],
    originalProducts: [
      {
        id: "quiet-studio",
        kind: "original",
        name: "Quiet Studio",
        description: "One-of-a-kind original oil pastel on paper.",
        imageUrl: assetImages[1],
        priceUsdCents: 12000,
        priceCurrency: "USD",
        priceMinor: 12000,
        available: true,
        status: "available",
        maxPerUser: 1,
        dimension: "21 × 29.7 cm · Unframed",
        artworkSurface: "paper",
        availableInTurkiye: true,
        availableInternationally: true,
      },
      {
        id: "evening-window",
        kind: "original",
        name: "Evening Window",
        description: "One-of-a-kind original oil pastel on paper.",
        imageUrl: assetImages[3],
        priceUsdCents: 14500,
        priceCurrency: "USD",
        priceMinor: 14500,
        available: true,
        status: "available",
        maxPerUser: 1,
        dimension: "30 × 40 cm · Unframed",
        artworkSurface: "paper",
        availableInTurkiye: true,
        availableInternationally: true,
      },
      {
        id: "untitled-study",
        kind: "original",
        name: "Untitled Study",
        description: "One-of-a-kind original oil pastel on paper.",
        imageUrl: assetImages[4],
        priceUsdCents: 12000,
        priceCurrency: "USD",
        priceMinor: 12000,
        available: true,
        status: "available",
        maxPerUser: 1,
        dimension: "28 × 38 cm · Unframed",
        artworkSurface: "paper",
        availableInTurkiye: true,
        availableInternationally: true,
      },
    ],
    studioMailPackages: [],
    mysteryMail: {
      storefrontMode: "not-available-yet",
      emptyState: DEFAULT_MYSTERY_MAIL_EMPTY_STATE,
    },
    siteLinks: {
      instagramUrl: "https://instagram.com/aedaart",
      tiktokUrl: "https://www.tiktok.com/@aedapaints",
      twitchUrl: "",
      kickUrl: "",
      discordUrl: "",
      youtubeUrl: "https://www.youtube.com/@AedaArt",
      instagramHandle: "@aedaart",
      tiktokHandle: "@aedapaints",
      youtubeLabel: "AedaArt",
      linkHubEnabled: true,
      linkHubDescription:
        "Original oil pastel art, studio prints and collectible mail.",
    },
  };
}

function isBrowser() {
  return typeof window !== "undefined";
}

const OBSOLETE_MIGRATION_STORAGE_KEYS = [
  LEGACY_BACKUP_KEY,
  STATUS_MIGRATION_BACKUP_KEY,
  PRINT_PRICING_BACKUP_KEY,
  PRINT_PRICING_REPORT_KEY,
] as const;

function isStorageQuotaError(error: unknown) {
  return (
    error instanceof DOMException &&
    (error.name === "QuotaExceededError" ||
      error.name === "NS_ERROR_DOM_QUOTA_REACHED")
  );
}

function clearObsoleteMigrationStorage() {
  OBSOLETE_MIGRATION_STORAGE_KEYS.forEach((key) =>
    localStorage.removeItem(key),
  );
}

function writeSettingsStorage(serialized: string) {
  try {
    localStorage.setItem(SETTINGS_STORAGE_KEY, serialized);
  } catch (error) {
    if (!isStorageQuotaError(error)) throw error;
    clearObsoleteMigrationStorage();
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, serialized);
    } catch (retryError) {
      if (!isStorageQuotaError(retryError)) throw retryError;
      throw new Error(
        "The product catalog is too large for browser storage. Remove unused legacy products or oversized embedded media, then try again.",
      );
    }
  }
  clearObsoleteMigrationStorage();
}

export function loadShopSettings(): ShopSettings {
  const defaults = getDefaultSettings();
  if (!isBrowser()) return defaults;
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (raw) {
      const saved = JSON.parse(raw);
      const storedVersion = Number(
        localStorage.getItem(SCHEMA_VERSION_KEY) || 0,
      );
      const normalized: ShopSettings = {
        ...defaults,
        ...saved,
        paletteSettings: {
          ...defaults.paletteSettings,
          ...(saved.paletteSettings || {}),
          types: Array.isArray(saved.paletteSettings?.types)
            ? saved.paletteSettings.types
            : defaults.paletteSettings.types,
          colors: Array.isArray(saved.paletteSettings?.colors)
            ? saved.paletteSettings.colors
            : defaults.paletteSettings.colors,
        },
        readyMadePalettes: Array.isArray(saved.readyMadePalettes)
          ? saved.readyMadePalettes.map((palette: ReadyMadePalette) => ({
              ...palette,
              colors: palette.colors || palette.description || "",
            }))
          : defaults.readyMadePalettes,
        mailClubEnabled: saved.mailClubEnabled !== false,
        mailClubEditions: Array.isArray(saved.mailClubEditions)
          ? saved.mailClubEditions
          : defaults.mailClubEditions,
        artCollections:
          Array.isArray(saved.artCollections) &&
          saved.artCollections.some(
            (item: ArtCollection) => item.id === "feelings",
          )
            ? saved.artCollections.map((item: ArtCollection) => ({
                ...item,
                visibleOnPaintingsPage: item.visibleOnPaintingsPage !== false,
              }))
            : defaults.artCollections,
        artEras: Array.isArray(saved.artEras) ? saved.artEras : [],
        movingImageProjects: Array.isArray(saved.movingImageProjects)
          ? saved.movingImageProjects
          : defaults.movingImageProjects,
        animationGalleryMedia: Array.isArray(saved.animationGalleryMedia)
          ? saved.animationGalleryMedia
          : defaults.animationGalleryMedia,
        illustrationGalleryMedia: Array.isArray(saved.illustrationGalleryMedia)
          ? saved.illustrationGalleryMedia
          : defaults.illustrationGalleryMedia,
        movingImagePage: {
          ...defaults.movingImagePage,
          ...(saved.movingImagePage || {}),
        },
        limitedEditionGroups: Array.isArray(saved.limitedEditionGroups)
          ? saved.limitedEditionGroups
          : [],
        weeklyLimitedCollections: Array.isArray(saved.weeklyLimitedCollections)
          ? saved.weeklyLimitedCollections
          : [],
        homepageContent: {
          ...defaults.homepageContent,
          ...(saved.homepageContent || {}),
          source: {
            ...defaults.homepageContent.source,
            ...(saved.homepageContent?.source || {}),
          },
          hero: {
            ...defaults.homepageContent.hero,
            ...(saved.homepageContent?.hero || {}),
          },
          paintingPath: {
            ...defaults.homepageContent.paintingPath,
            ...(saved.homepageContent?.paintingPath || {}),
          },
          movingPath: {
            ...defaults.homepageContent.movingPath,
            ...(saved.homepageContent?.movingPath || {}),
          },
          studioLetter: {
            ...defaults.homepageContent.studioLetter,
            ...(saved.homepageContent?.studioLetter || {}),
          },
          about: {
            ...defaults.homepageContent.about,
            ...(saved.homepageContent?.about || {}),
          },
        },
        animationMerchProductIds: Array.isArray(saved.animationMerchProductIds)
          ? saved.animationMerchProductIds
          : [],
        mysteryMail: {
          ...defaults.mysteryMail,
          ...(saved.mysteryMail || {}),
          emptyState: {
            ...DEFAULT_MYSTERY_MAIL_EMPTY_STATE,
            ...(saved.mysteryMail?.emptyState || {}),
          },
        },
        siteLinks: {
          ...defaults.siteLinks,
          ...(saved.siteLinks || {}),
        },
        printProducts: Array.isArray(saved.printProducts)
          ? saved.printProducts.map(
              (product: ManagedProduct, index: number) => {
                const isPrint = (product.category || "print") === "print";
                const printOptions = isPrint
                  ? product.printOptions || {
                      sizes: [
                        {
                          id: `legacy-${product.id}`,
                          label: product.dimension || "Standard",
                          additionalPriceUsdCents: 0,
                          available: true,
                          isBaseSize: true,
                          displayOrder: 1,
                        },
                      ],
                      framing: {
                        unframedAvailable: true,
                        framedAvailable: false,
                        frameAdditionalPriceUsdCents: 0,
                      },
                    }
                  : undefined;
                const migratedOptions = printOptions
                  ? {
                      ...printOptions,
                      sizes: printOptions.sizes.map((size) => {
                        const absolutePrice = (size as any)
                          .absolutePriceUsdCents;
                        return Number.isInteger(absolutePrice)
                          ? {
                              ...size,
                              additionalPriceUsdCents: Math.max(
                                0,
                                absolutePrice - product.priceUsdCents,
                              ),
                            }
                          : size;
                      }),
                      framing: {
                        ...printOptions.framing,
                        frameAdditionalPriceUsdCents: Number.isInteger(
                          (printOptions.framing as any)
                            .absoluteFramePriceUsdCents,
                        )
                          ? Math.max(
                              0,
                              (printOptions.framing as any)
                                .absoluteFramePriceUsdCents -
                                product.priceUsdCents,
                            )
                          : printOptions.framing.frameAdditionalPriceUsdCents,
                      },
                    }
                  : undefined;
                const normalizedOptions = migratedOptions
                  ? normalizePrintOptions(migratedOptions)
                  : undefined;
                const printOptionWarnings = (normalizedOptions?.sizes || [])
                  .filter((size) => formatPrintSize(size).mismatch)
                  .map(
                    (size) =>
                      `${size.label}: centimetre and inch measurements do not match. Review this size in admin.`,
                  );
                const normalized = {
                  category: "print" as const,
                  slug: product.slug || product.id,
                  galleryImages: product.galleryImages || [],
                  galleryImagesTurkiye: product.galleryImagesTurkiye,
                  galleryImagesInternational:
                    product.galleryImagesInternational,
                  displayOrder: product.displayOrder ?? index + 1,
                  freeShippingInTurkiye: false,
                  ...product,
                  status: normalizeProductStatus(
                    product.status,
                    product.available,
                  ),
                  available:
                    normalizeProductStatus(
                      product.status,
                      product.available,
                    ) === "published",
                  printOptions: normalizedOptions,
                  printOptionWarnings,
                };
                return isAceoProduct(normalized)
                  ? {
                      ...normalized,
                      dimension: ACEO_DIMENSION,
                      inventory: Math.min(
                        1,
                        Math.max(0, normalized.inventory ?? 1),
                      ),
                      maxPerUser: 1,
                      availableInTurkiye: true,
                      availableInternationally: false,
                      freeShippingInTurkiye: true,
                      paintedLive: true,
                      ...(normalized.inventory === 0 &&
                      normalized.status === "published"
                        ? { status: "sold_out" as const, available: false }
                        : {}),
                      printOptions: undefined,
                      fourthwallProductId: undefined,
                      fourthwallProductUrl: undefined,
                      fourthwallLinkType: undefined,
                    }
                  : normalized;
              },
            )
          : defaults.printProducts,
        originalProducts: Array.isArray(saved.originalProducts)
          ? saved.originalProducts.map((product: ManagedProduct) => ({
              availableInTurkiye: true,
              availableInternationally: true,
              ...product,
              artworkSurface: normalizeArtworkSurface(product.artworkSurface),
              status: normalizeOriginalStatus(
                product.status,
                product.available,
              ),
              available:
                normalizeOriginalStatus(product.status, product.available) ===
                "available",
            }))
          : defaults.originalProducts,
        studioMailPackages: Array.isArray(saved.studioMailPackages)
          ? saved.studioMailPackages.map((item: StudioMailPackage) => ({
              ...item,
              status: normalizeProductStatus(item.status, item.inventory > 0),
              // Keep accepting the legacy product title while presenting it as Mystery Mail.
              title: item.title.replace(/^Studio Mail/i, "Mystery Mail"),
              expiresAt: item.expiresAt || "2026-12-31T20:59:00.000Z",
              timezone: item.timezone || "Europe/Istanbul",
              maximumQuantity: item.maximumQuantity || 2,
              includesExclusivePrint: true as const,
              includesStickers: true as const,
              mysteryItemsNote:
                item.mysteryItemsNote || "Other mystery studio items",
            }))
          : defaults.studioMailPackages,
      };
      if (storedVersion < ADMIN_DATA_SCHEMA_VERSION) {
        writeSettingsStorage(JSON.stringify(normalized));
        localStorage.setItem(
          SCHEMA_VERSION_KEY,
          String(ADMIN_DATA_SCHEMA_VERSION),
        );
        if (import.meta.env.DEV) {
          const review = [
            ...normalized.originalProducts,
            ...normalized.printProducts,
            ...normalized.studioMailPackages,
          ].filter((product) => product.status === "sold_out");
          console.info("Product status migration complete", {
            version: ADMIN_DATA_SCHEMA_VERSION,
            backupKey: STATUS_MIGRATION_BACKUP_KEY,
            normalizedRecords: review.map((product) => product.id),
          });
        }
      }
      return normalized;
    }
    const legacyRaw = localStorage.getItem(LEGACY_SETTINGS_KEY);
    if (!legacyRaw) return defaults;
    const legacy = JSON.parse(legacyRaw);
    if (!localStorage.getItem(LEGACY_BACKUP_KEY))
      localStorage.setItem(LEGACY_BACKUP_KEY, legacyRaw);
    const migrate = (p: any): ManagedProduct => ({
      ...p,
      priceUsdCents: Number(p.priceUsdCents ?? p.priceCents ?? 0),
    });
    const migrated: ShopSettings = {
      ...defaults,
      whatsapp: {
        ...defaults.whatsapp,
        number: String(legacy.whatsappNumber || "").replace(/\D/g, ""),
      },
      printProducts: (Array.isArray(legacy.printProducts)
        ? legacy.printProducts
        : defaults.printProducts
      ).map(migrate),
      originalProducts: (Array.isArray(legacy.originalProducts)
        ? legacy.originalProducts
        : defaults.originalProducts
      ).map((product: ManagedProduct) => ({
        ...migrate(product),
        artworkSurface: normalizeArtworkSurface(product.artworkSurface),
      })),
    };
    writeSettingsStorage(JSON.stringify(migrated));
    localStorage.setItem(SCHEMA_VERSION_KEY, String(ADMIN_DATA_SCHEMA_VERSION));
    localStorage.removeItem(LEGACY_SETTINGS_KEY);
    if (import.meta.env.DEV)
      console.info("Admin data migration complete", {
        version: ADMIN_DATA_SCHEMA_VERSION,
        originals: migrated.originalProducts.length,
        prints: migrated.printProducts.length,
        studioMail: migrated.studioMailPackages.length,
      });
    return migrated;
  } catch {
    return defaults;
  }
}
function saveShopSettingsLocally(settings: ShopSettings) {
  if (!isBrowser()) return;
  const normalizeManaged = (product: ManagedProduct): ManagedProduct => {
    const status = normalizeProductStatus(product.status, product.available);
    return { ...product, status, available: status === "published" };
  };
  const canonical: ShopSettings = {
    ...settings,
    originalProducts: settings.originalProducts.map((product) => {
      const status = normalizeOriginalStatus(product.status, product.available);
      return {
        ...product,
        priceCurrency: product.priceCurrency === "TRY" ? "TRY" : "USD",
        priceMinor: product.priceMinor ?? product.priceUsdCents,
        artworkSurface: normalizeArtworkSurface(product.artworkSurface),
        status,
        available: status === "available",
      };
    }),
    printProducts: settings.printProducts.map((product) => {
      const normalized = {
        ...normalizeManaged(product),
        priceCurrency: "TRY" as const,
        priceMinor: product.priceMinor ?? product.priceUsdCents,
      };
      return isAceoProduct(product)
        ? {
            ...normalized,
            dimension: ACEO_DIMENSION,
            inventory: Math.min(1, Math.max(0, product.inventory ?? 1)),
            maxPerUser: 1,
            availableInTurkiye: true,
            availableInternationally: false,
            freeShippingInTurkiye: true,
            paintedLive: true,
            ...(product.inventory === 0 && normalized.status === "published"
              ? { status: "sold_out" as const, available: false }
              : {}),
            printOptions: undefined,
            fourthwallProductId: undefined,
            fourthwallProductUrl: undefined,
            fourthwallLinkType: undefined,
          }
        : normalized;
    }),
    studioMailPackages: settings.studioMailPackages.map((product) => ({
      ...product,
      priceCurrency: "TRY",
      priceMinor: product.priceMinor ?? product.priceUsdCents,
      status: normalizeProductStatus(product.status, product.inventory > 0),
    })),
  };
  const serialized = JSON.stringify(canonical);
  writeSettingsStorage(serialized);
  if (localStorage.getItem(SETTINGS_STORAGE_KEY) !== serialized)
    throw new Error("The product record could not be verified after saving");
  window.dispatchEvent(new Event("shop-settings:updated"));
  return canonical;
}

async function persistShopSettingsToServer(canonical: ShopSettings) {
  const password = sessionStorage.getItem("aida-admin-password");
  if (!password) throw new Error("Admin authentication is required.");
  const response = await fetch("/api/admin/shop-settings", {
    method: "PUT",
    headers: {
      "content-type": "application/json",
      "x-admin-password": password,
    },
    body: JSON.stringify({ settings: canonical }),
  });
  if (!response.ok) {
    const payload = await response.json().catch(() => ({}));
    throw new Error(
      payload.error || "The catalog could not be saved to the database.",
    );
  }
}

function announceShopSettingsSyncError(error: unknown) {
  window.dispatchEvent(
    new CustomEvent("shop-settings:sync-error", {
      detail:
        error instanceof Error
          ? error.message
          : "The catalog could not be saved to the database.",
    }),
  );
}

export function saveShopSettings(settings: ShopSettings) {
  const canonical = saveShopSettingsLocally(settings);
  if (!canonical || !isBrowser()) return;
  if (!sessionStorage.getItem("aida-admin-password")) return;
  void persistShopSettingsToServer(canonical).catch((error) => {
    announceShopSettingsSyncError(error);
  });
}

export async function saveShopSettingsAndWait(settings: ShopSettings) {
  const canonical = saveShopSettingsLocally(settings);
  if (!canonical || !isBrowser()) return;
  try {
    await persistShopSettingsToServer(canonical);
  } catch (error) {
    announceShopSettingsSyncError(error);
    throw error;
  }
}

function hasValidWhatsappNumber(settings: ShopSettings) {
  return /^\d{8,15}$/.test(settings.whatsapp.number);
}

function mergeRemoteShopSettings(remote: ShopSettings) {
  const local = loadShopSettings();
  if (!hasValidWhatsappNumber(remote) && hasValidWhatsappNumber(local)) {
    return {
      ...remote,
      whatsapp: {
        ...remote.whatsapp,
        enabled: local.whatsapp.enabled,
        number: local.whatsapp.number,
      },
    };
  }
  return remote;
}

let shopSettingsHydration: Promise<void> | null = null;

export function hydrateShopSettingsFromServer(seedIfEmpty = false) {
  if (!isBrowser()) return Promise.resolve();
  if (shopSettingsHydration) return shopSettingsHydration;
  const password = window.location.pathname.startsWith("/admin")
    ? sessionStorage.getItem("aida-admin-password") : null;
  shopSettingsHydration = fetch("/api/shop-settings", {
    cache: "no-store",
    headers: password ? { "x-admin-password": password } : undefined,
  })
    .then(async (response) => {
      if (response.status === 204) {
        if (seedIfEmpty) saveShopSettings(loadShopSettings());
        return;
      }
      if (!response.ok) return;
      const payload = await response.json();
      if (payload?.settings) {
        const merged = mergeRemoteShopSettings(payload.settings);
        saveShopSettingsLocally(merged);
        if (
          seedIfEmpty &&
          !hasValidWhatsappNumber(payload.settings) &&
          hasValidWhatsappNumber(merged)
        )
          saveShopSettings(merged);
      }
    })
    .finally(() => {
      shopSettingsHydration = null;
    });
  return shopSettingsHydration;
}

export function getActiveShoppingRegion(): ShoppingRegion {
  if (!isBrowser()) return "TR";
  const stored = localStorage.getItem(ACTIVE_REGION_KEY);
  return stored === "INTERNATIONAL" ? "INTERNATIONAL" : "TR";
}
export function hasActiveShoppingRegionPreference() {
  if (!isBrowser()) return false;
  return localStorage.getItem(ACTIVE_REGION_KEY) !== null;
}
export function setActiveShoppingRegion(region: ShoppingRegion) {
  if (!isBrowser()) return;
  localStorage.setItem(ACTIVE_REGION_KEY, region);
  window.dispatchEvent(
    new CustomEvent("shop-region:updated", { detail: region }),
  );
}

export function getCanonicalCartItemPricing(
  item: CartItem,
  settings: ShopSettings = loadShopSettings(),
) {
  if (["custom-palette", "ready-palette", "mail-club"].includes(item.kind)) {
    const sale =
      item.kind === "custom-palette"
        ? settings.paletteSettings.sale
        : item.kind === "ready-palette"
          ? settings.readyMadePalettes.find(
              (entry) => entry.id === item.productId,
            )?.sale
          : settings.mailClubEditions.find(
              (entry) => entry.id === item.productId,
            )?.sale;
    const regular = item.canonicalPriceMinor ?? item.priceUsdCents;
    const salePricing = calculateProductSale(regular, sale);
    const final = salePricing.finalPriceMinor;
    return {
      currency: (item.displayCurrency ||
        item.canonicalCurrency ||
        "TRY") as CurrencyCode,
      unitPriceCents: final,
      lineTotalCents: final * item.quantity,
      regularUnitPriceCents: regular,
      productDiscountPercentage: salePricing.percentage,
      productDiscountAmountCents: salePricing.discountAmountMinor,
    };
  }
  if (item.convertedUnitPriceMinor != null && item.displayCurrency === "TRY") {
    const originalId =
      item.productId || item.id.split(":")[0].replace(/^original-/, "");
    const sale = settings.originalProducts.find(
      (entry) => entry.id === originalId,
    )?.sale;
    const salePricing = calculateProductSale(
      item.convertedUnitPriceMinor,
      sale,
    );
    const final = salePricing.finalPriceMinor;
    return {
      currency: "TRY" as const,
      unitPriceCents: final,
      lineTotalCents: final * item.quantity,
      regularUnitPriceCents: item.convertedUnitPriceMinor,
      productDiscountPercentage: salePricing.percentage,
      productDiscountAmountCents: salePricing.discountAmountMinor,
    };
  }
  if (!item.printConfiguration) {
    const baseId = item.id.split(":")[0];
    const product =
      item.kind === "original"
        ? settings.originalProducts.find(
            (entry) =>
              entry.id === (item.productId || baseId.replace(/^original-/, "")),
          )
        : settings.printProducts.find(
            (entry) =>
              entry.id ===
              (item.productId ||
                baseId
                  .replace(/^print-product-/, "")
                  .replace(/^product-/, "")
                  .replace(/^aceo-/, "")),
          );
    const regular =
      product?.priceUsdCents ?? item.canonicalPriceMinor ?? item.priceUsdCents;
    const salePricing = calculateProductSale(regular, product?.sale);
    const final = salePricing.finalPriceMinor;
    return {
      currency: (item.displayCurrency ||
        item.canonicalCurrency ||
        (item.kind === "original" ? "USD" : "TRY")) as CurrencyCode,
      unitPriceCents: final,
      lineTotalCents: final * item.quantity,
      regularUnitPriceCents: regular,
      productDiscountPercentage: salePricing.percentage,
      productDiscountAmountCents: salePricing.discountAmountMinor,
    };
  }

  const productId =
    item.productId ||
    item.id
      .split(":")[0]
      .replace(/^print-product-/, "")
      .replace(/^product-/, "");
  const product = settings.printProducts.find(
    (entry) => entry.id === productId,
  );
  const size = product?.printOptions?.sizes.find(
    (entry) => entry.id === item.printConfiguration?.sizeId,
  );
  if (!product?.printOptions || !size?.available) return null;
  const finish = item.printConfiguration.framing;
  if (
    finish === "framed"
      ? !product.printOptions.framing.framedAvailable
      : !product.printOptions.framing.unframedAvailable
  )
    return null;

  const salePricing = calculateProductSale(product.priceUsdCents, product.sale);
  const pricing = calculatePrintPrice({
    basePriceCents: salePricing.finalPriceMinor,
    sizePriceDifferenceCents: size.additionalPriceUsdCents,
    finishPriceDifferenceCents: getFinishPriceDifference(
      product.printOptions,
      finish,
    ),
    quantity: item.quantity,
  });
  return {
    ...pricing,
    currency: "TRY" as const,
    regularUnitPriceCents:
      product.priceUsdCents +
      size.additionalPriceUsdCents +
      getFinishPriceDifference(product.printOptions, finish),
    productDiscountPercentage: salePricing.percentage,
    productDiscountAmountCents: salePricing.discountAmountMinor,
  };
}

/**
 * One normalized pricing result for basket rows and basket totals.
 * Amounts are minor units in `currency`; consumers must not apply FX again.
 */
export function getBasketItemPricing(
  item: CartItem,
  settings: ShopSettings = loadShopSettings(),
) {
  const pricing = getCanonicalCartItemPricing(item, settings);
  if (!pricing) return null;
  return {
    currency: pricing.currency,
    unitPriceCents: pricing.unitPriceCents,
    originalUnitPriceCents: pricing.regularUnitPriceCents,
    discountPercentage: pricing.productDiscountPercentage,
    discountAmountCents: pricing.productDiscountAmountCents,
    lineTotalCents: pricing.lineTotalCents,
  };
}

export function loadCart(
  region: ShoppingRegion = getActiveShoppingRegion(),
): CartItem[] {
  if (!isBrowser()) return [];
  try {
    let raw = localStorage.getItem(CART_STORAGE_KEYS[region]);
    if (!raw && region === "TR") {
      raw = localStorage.getItem(LEGACY_CART_STORAGE_KEY);
      if (raw) localStorage.setItem(CART_STORAGE_KEYS.TR, raw);
    }
    const storedItems = raw
      ? (JSON.parse(raw) as Array<Record<string, unknown>>)
      : [];
    const cart = storedItems.filter(
      (item) => item.kind !== "studio-mail",
    ) as unknown as CartItem[];
    const settings = loadShopSettings();
    return cart.map((item) => {
      const originalId = item.id.startsWith("original-")
        ? item.id.slice("original-".length)
        : null;
      const baseItemId = item.id.split(":")[0];
      const printId = baseItemId.startsWith("print-product-")
        ? baseItemId.slice("print-product-".length)
        : baseItemId.startsWith("product-")
          ? baseItemId.slice("product-".length)
          : null;
      const aceoId = baseItemId.startsWith("aceo-")
        ? baseItemId.slice("aceo-".length)
        : null;
      const product =
        item.kind === "mail-club"
          ? settings.mailClubEditions.find(
              (entry) => entry.id === item.productId,
            )
          : item.kind === "ready-palette"
            ? settings.readyMadePalettes.find(
                (entry) => entry.id === item.productId,
              )
            : originalId
              ? settings.originalProducts.find(
                  (entry) => entry.id === originalId,
                )
              : printId || aceoId
                ? settings.printProducts.find(
                    (entry) => entry.id === (printId || aceoId),
                  )
                : undefined;
      if (!product) return item;
      const configuredColorImage =
        "category" in product && product.category === "tshirt"
          ? normalizeTshirtColors(product.tshirtOptions).find(
              (color) => color.id === item.selectedColor,
            )?.imageUrl
          : undefined;
      const refreshed = {
        ...item,
        title:
          ("name" in product ? product.name : product.title) ||
          getCartItemDisplayName(item),
        imageUrl:
          configuredColorImage ||
          ("imageUrl" in product ? product.imageUrl : product.coverImage),
      };
      const pricing = getCanonicalCartItemPricing(refreshed, settings);
      if (!pricing) return refreshed;
      return {
        ...refreshed,
        priceChanged:
          item.calculatedUnitPriceUsdCents != null &&
          item.calculatedUnitPriceUsdCents !== pricing.unitPriceCents,
        priceUsdCents: pricing.unitPriceCents,
        calculatedUnitPriceUsdCents: pricing.unitPriceCents,
        calculatedLineTotalUsdCents: pricing.lineTotalCents,
        printConfiguration: refreshed.printConfiguration
          ? {
              ...refreshed.printConfiguration,
              finalUnitPriceUsdCents: pricing.unitPriceCents,
              lineTotalUsdCents: pricing.lineTotalCents,
            }
          : undefined,
      };
    });
  } catch {
    return [];
  }
}
export function saveCart(
  cart: CartItem[],
  region: ShoppingRegion = getActiveShoppingRegion(),
) {
  if (!isBrowser()) return;
  localStorage.setItem(CART_STORAGE_KEYS[region], JSON.stringify(cart));
  window.dispatchEvent(new Event("cart:updated"));
}
export function clearCart(region: ShoppingRegion = getActiveShoppingRegion()) {
  saveCart([], region);
}
export function getCartCount(
  region: ShoppingRegion = getActiveShoppingRegion(),
) {
  return loadCart(region).reduce((n, x) => n + x.quantity, 0);
}
export function addItemToCart(
  item: CartItem,
  maxPerUser: number,
  region: ShoppingRegion = getActiveShoppingRegion(),
) {
  if (item.productOrigin === "fourthwall")
    return {
      ok: false,
      reason: "International products are ordered directly through Fourthwall.",
    };
  if (region === "INTERNATIONAL" && item.kind !== "original")
    return {
      ok: false,
      reason: "The International basket accepts original paintings only.",
    };
  const settings = loadShopSettings();
  if (!isCartItemAvailable(item, settings, Date.now(), region))
    return { ok: false, reason: "This item is no longer available." };
  const canonicalPricing = getCanonicalCartItemPricing(item, settings);
  if (!canonicalPricing)
    return {
      ok: false,
      reason: "This print configuration is no longer available.",
    };
  item = {
    ...item,
    priceUsdCents: canonicalPricing.unitPriceCents,
    calculatedUnitPriceUsdCents: canonicalPricing.unitPriceCents,
    calculatedLineTotalUsdCents: canonicalPricing.lineTotalCents,
    printConfiguration: item.printConfiguration
      ? {
          ...item.printConfiguration,
          finalUnitPriceUsdCents: canonicalPricing.unitPriceCents,
          lineTotalUsdCents: canonicalPricing.lineTotalCents,
        }
      : undefined,
  };
  const cart = loadCart(region);
  const lineId = item.configurationKey
    ? `${item.id}:${item.configurationKey}`
    : item.id;
  const normalizedItem = { ...item, id: lineId };
  const existing = cart.find((x) => x.id === lineId);
  const next = (existing?.quantity || 0) + item.quantity;
  const max = Math.max(
    1,
    item.kind === "original" || item.kind === "aceo" ? 1 : maxPerUser,
  );
  if (next > max)
    return { ok: false, reason: `You can add up to ${max} of this piece.` };
  if (existing) existing.quantity = next;
  else
    cart.push({
      ...normalizedItem,
      productOrigin: "local",
      maxQuantity: max,
    });
  saveCart(cart, region);
  trackAnalytics(
    item.kind === "mail-club"
      ? "mail_club_added_to_basket"
      : item.kind === "ready-palette"
        ? "ready_palette_added_to_basket"
        : "add_to_basket",
    {
      entityType: item.kind,
      entityId: item.id.split(":")[0],
      entityName: item.title,
      metadata: {
        productType: item.kind,
        quantity: item.quantity,
        currency: region === "TR" ? "TRY" : "USD",
        total: canonicalPricing.lineTotalCents,
      },
    },
  );
  return { ok: true };
}

export function isCartItemAvailable(
  item: CartItem,
  settings: ShopSettings = loadShopSettings(),
  now = Date.now(),
  region: ShoppingRegion = getActiveShoppingRegion(),
) {
  if (item.kind === "custom-palette")
    return region === "TR" && settings.paletteSettings.enabled;
  if (item.kind === "ready-palette") {
    const product = settings.readyMadePalettes.find(
      (entry) => entry.id === item.productId,
    );
    return Boolean(
      region === "TR" &&
      product &&
      product.status === "available" &&
      product.stock >= item.quantity,
    );
  }
  if (item.kind === "mail-club") {
    const edition = settings.mailClubEditions.find(
      (entry) => entry.id === item.productId,
    );
    const nowIso = new Date(now).toISOString();
    return Boolean(
      region === "TR" &&
      edition?.enabled &&
      edition.current &&
      edition.status === "published" &&
      edition.stock >= item.quantity &&
      (!edition.availabilityStart || edition.availabilityStart <= nowIso) &&
      (!edition.availabilityEnd || edition.availabilityEnd >= nowIso),
    );
  }
  const baseItemId = item.id.split(":")[0];
  if (item.kind === "original") {
    const id = baseItemId.replace(/^original-/, "");
    const product = settings.originalProducts.find((entry) => entry.id === id);
    return Boolean(
      product &&
      isPurchasable(product) &&
      (region === "TR"
        ? product.availableInTurkiye !== false
        : product.availableInternationally !== false),
    );
  }

  if (item.kind === "aceo") {
    const id = baseItemId.replace(/^aceo-/, "");
    const product = settings.printProducts.find((entry) => entry.id === id);
    return Boolean(
      region === "TR" &&
      product &&
      isAceoProduct(product) &&
      product.inventory === 1 &&
      isPurchasable(product),
    );
  }

  const id = baseItemId.replace(/^print-product-/, "").replace(/^product-/, "");
  const product = settings.printProducts.find((entry) => entry.id === id);
  if (!product || !isPurchasable(product)) return false;
  if (product.category === "tshirt") {
    const color = normalizeTshirtColors(product.tshirtOptions).find(
      (entry) => entry.id === item.selectedColor,
    );
    if (!color?.available) return false;
  }
  if (item.printConfiguration) {
    const size = product.printOptions?.sizes.find(
      (entry) => entry.id === item.printConfiguration?.sizeId,
    );
    if (!size?.available) return false;
    const framing = product.printOptions?.framing;
    if (
      item.printConfiguration.framing === "framed"
        ? !framing?.framedAvailable
        : !framing?.unframedAvailable
    )
      return false;
  }
  return true;
}
export function updateCartItemQuantity(
  id: string,
  quantity: number,
  region: ShoppingRegion = getActiveShoppingRegion(),
) {
  const cart = loadCart(region);
  const item = cart.find((x) => x.id === id);
  if (!item) return;
  const safe = Math.min(Math.max(0, quantity), item.maxQuantity || 99);
  saveCart(
    safe === 0
      ? cart.filter((x) => x.id !== id)
      : cart.map((x) => (x.id === id ? { ...x, quantity: safe } : x)),
    region,
  );
}
export function removeCartItem(
  id: string,
  region: ShoppingRegion = getActiveShoppingRegion(),
) {
  const item = loadCart(region).find((entry) => entry.id === id);
  saveCart(
    loadCart(region).filter((x) => x.id !== id),
    region,
  );
  if (item)
    trackAnalytics("remove_from_basket", {
      entityType: item.kind,
      entityId: item.id.split(":")[0],
      entityName: item.title,
      metadata: { productType: item.kind, quantity: item.quantity },
    });
}
