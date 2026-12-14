import Shell from "@/components/layout/Shell";
import { usePageMeta } from "@/hooks/use-page-meta";
import { useServerNow } from "@/hooks/use-server-now";
import { useShopSettings } from "@/hooks/use-shop-settings";
import { isHomepagePage, resolveHomepagePage } from "@/lib/homepage-mode";
import { PaintingsIndex } from "@/pages/Collections";
import { MovingImage, MovingImageLayout } from "@/pages/MovingImage";
import SeriesHomepage from "@/pages/SeriesHomepage";
import UnifiedShop from "@/pages/UnifiedShop";
import { Link } from "wouter";
import { useLocale } from "@/lib/locale";

export default function HomepageEntry() {
  const settings = useShopSettings();
  const { locale } = useLocale();
  const shoppingLinks = <nav aria-label={locale === "tr" ? "Mağaza" : "Shop"} className="section-shell flex flex-wrap gap-3 py-3">
    <Link href="/shop?category=prints" className="button-primary">{locale === "tr" ? "Baskıları incele" : "Shop Prints"}</Link>
    <Link href="/paintings" className="button-link">{locale === "tr" ? "Orijinalleri keşfet" : "Explore Originals"}</Link>
  </nav>;
  const now = useServerNow();
  const preview = new URLSearchParams(window.location.search).get("homepage-preview");
  const selected = isHomepagePage(preview)
    ? preview
    : resolveHomepagePage(settings.homepageContent.source, now);

  usePageMeta(
    "Aeda Art | Limited Editions & Original Paintings",
    "Weekly limited editions, available original paintings and art prints by Aida Ramezani.",
    selected !== null,
  );

  if (selected === "moving-image")
    return (
      <MovingImageLayout>
        {shoppingLinks}
        <MovingImage embeddedAsHomepage />
      </MovingImageLayout>
    );

  return (
    <Shell>
      {selected && selected !== "prints" && shoppingLinks}
      {selected === "paintings" || selected === "originals" ? (
        <PaintingsIndex embeddedAsHomepage />
      ) : selected === "prints" ? (
        <UnifiedShop embeddedAsHomepage />
      ) : (
        <SeriesHomepage siteLinks={settings.siteLinks} />
      )}
    </Shell>
  );
}
