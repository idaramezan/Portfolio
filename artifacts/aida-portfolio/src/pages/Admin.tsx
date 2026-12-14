import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import Dashboard from "@/pages/admin/Dashboard";
import Catalog from "@/pages/admin/Catalog";
import ProductEditor from "@/pages/admin/ProductEditor";
import Inventory from "@/pages/admin/Inventory";
import Media from "@/pages/admin/Media";
import SettingsPage from "@/pages/admin/Settings";
import Orders from "@/pages/admin/Orders";
import Subscribers from "@/pages/admin/Subscribers";
import CampaignComposer from "@/pages/admin/CampaignComposer";
import FeaturedStudioLetter from "@/pages/admin/FeaturedStudioLetter";
import EventRegistrations from "@/pages/admin/EventRegistrations";
import EventBanner from "@/pages/admin/EventBanner";
import EventsAdmin, { EventReviewsAdmin } from "@/pages/admin/Events";
import HundredWindowsAdmin from "@/pages/admin/HundredWindows";
import Analytics from "@/pages/admin/Analytics";
import DiscountCodes from "@/pages/admin/DiscountCodes";
import { StickerDropEditor, StickerDropList } from "@/pages/admin/StickerDrop";
import { hydrateShopSettingsFromServer } from "@/lib/store";
import CommerceCollections from "@/pages/admin/CommerceCollections";
import ProductDrops from "@/pages/admin/ProductDrops";
import FourthwallCatalog from "@/pages/admin/FourthwallCatalog";
import PaletteEditor from "@/pages/admin/PaletteEditor";
import PortfolioContent from "@/pages/admin/PortfolioContent";
import Enquiries from "@/pages/admin/Enquiries";
import HomepageContentAdmin from "@/pages/admin/HomepageContent";
import WeeklyLimitedCollections from "@/pages/admin/WeeklyLimitedCollections";
import ArtErasAdmin from "@/pages/admin/ArtEras";
import HomepageSettings from "@/pages/admin/HomepageSettings";

const USER = "thisisme";
const PASS = "a0019280718";
export const ADMIN_PASSWORD_SESSION_KEY = "aida-admin-password";

export default function Admin() {
  const [location] = useLocation();
  const [authenticated, setAuthenticated] = useState(
    () =>
      import.meta.env.DEV ||
      sessionStorage.getItem("aida-admin-authenticated") === "true",
  );
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [syncError, setSyncError] = useState("");
  const [catalogReady, setCatalogReady] = useState(false);
  useEffect(() => {
    if (!authenticated) {
      setCatalogReady(false);
      return;
    }
    void hydrateShopSettingsFromServer(true).finally(() =>
      setCatalogReady(true),
    );
  }, [authenticated]);
  useEffect(() => {
    const showSyncError = (event: Event) =>
      setSyncError(
        (event as CustomEvent<string>).detail ||
          "The catalog could not be saved to the database.",
      );
    window.addEventListener("shop-settings:sync-error", showSyncError);
    return () =>
      window.removeEventListener("shop-settings:sync-error", showSyncError);
  }, []);
  if (!authenticated)
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#f3efe6] p-4">
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (username === USER && password === PASS) {
              sessionStorage.setItem("aida-admin-authenticated", "true");
              sessionStorage.setItem(ADMIN_PASSWORD_SESSION_KEY, password);
              setAuthenticated(true);
            } else setError("The username or password is incorrect.");
          }}
          className="w-full max-w-md border border-ink/10 bg-paper p-7 shadow-lg"
        >
          <p className="text-xs font-bold uppercase tracking-[.2em] text-coral">
            Protected studio management
          </p>
          <h1 className="mt-3 font-serif text-3xl">Admin sign in</h1>
          <label className="mt-6 block text-sm font-semibold">
            Username
            <input
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="mt-2 h-11 w-full border border-ink/15 bg-paper px-3"
            />
          </label>
          <label className="mt-4 block text-sm font-semibold">
            Password
            <input
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-2 h-11 w-full border border-ink/15 bg-paper px-3"
            />
          </label>
          {error && (
            <p role="alert" className="mt-3 text-sm font-semibold text-coral">
              {error}
            </p>
          )}
          <button className="button-primary mt-6 w-full">Sign in</button>
        </form>
      </main>
    );
  if (!catalogReady)
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#f3efe6]">
        <p className="font-semibold">Loading catalog…</p>
      </main>
    );
  if (syncError)
    return (
      <main className="min-h-screen bg-[#f3efe6] p-6">
        <div
          role="alert"
          className="mx-auto max-w-3xl border border-coral/30 bg-paper p-6"
        >
          <h1 className="font-serif text-3xl">Catalog sync failed</h1>
          <p className="mt-3">{syncError}</p>
          <p className="mt-2 text-sm text-ink/65">
            Your browser copy is still available. Check the database connection
            and admin password, then reload and save again.
          </p>
          <button
            className="button-primary mt-5"
            onClick={() => setSyncError("")}
          >
            Return to admin
          </button>
        </div>
      </main>
    );
  const editor = location.match(/^\/admin\/(originals|prints)\/(new|[^/]+)$/);
  if (editor)
    return <ProductEditor kind={editor[1] as "originals" | "prints"} />;
  if (location === "/admin/originals") return <Catalog kind="originals" />;
  if (location === "/admin/prints") return <Catalog kind="prints" />;
  if (location === "/admin/product-drops") return <ProductDrops />;
  if (location === "/admin/print-catalog") return <FourthwallCatalog />;
  if (location === "/admin/art-eras") return <ArtErasAdmin />;
  if (location === "/admin/products") return <Catalog kind="prints" />;
  if (location === "/admin/inventory") return <Inventory />;
  const paletteEditor = location.match(/^\/admin\/palettes\/(new|[^/]+)$/);
  if (paletteEditor) return <PaletteEditor id={paletteEditor[1]} />;
  if (location === "/admin/palettes")
    return <CommerceCollections section="palettes" />;
  if (location === "/admin/mail-club")
    return <CommerceCollections section="mail-club" />;
  if (location === "/admin/animation-merch")
    return <CommerceCollections section="animation-merch" />;
  if (location === "/admin/weekly-limited-collections")
    return <WeeklyLimitedCollections />;
  if (location === "/admin/site-content/homepage")
    return <HomepageContentAdmin />;
  if (location === "/admin/site-content/homepage-settings")
    return <HomepageSettings />;
  if (location === "/admin/moving-image")
    return <PortfolioContent section="moving-image" />;
  if (location === "/admin/enquiries") return <Enquiries />;
  if (location === "/admin/orders") return <Orders />;
  if (location === "/admin/discount-codes") return <DiscountCodes />;
  if (location === "/admin/subscribers/compose") return <CampaignComposer />;
  if (location === "/admin/subscribers/featured-letter")
    return <FeaturedStudioLetter />;
  if (location === "/admin/events/painting-day") return <EventRegistrations />;
  if (location === "/admin/events/reviews") return <EventReviewsAdmin />;
  const eventEditor = location.match(/^\/admin\/events\/([^/]+)$/);
  if (eventEditor) return <EventsAdmin eventId={eventEditor[1]} />;
  if (location === "/admin/events") return <EventsAdmin />;
  if (location === "/admin/marketing/event-banner") return <EventBanner />;
  if (location === "/admin/marketing/100-windows")
    return <HundredWindowsAdmin />;
  if (location === "/admin/sticker-drop") return <StickerDropList />;
  const stickerDrop = location.match(/^\/admin\/sticker-drop\/(new|[^/]+)$/);
  if (stickerDrop) return <StickerDropEditor id={stickerDrop[1]} />;
  if (
    location === "/admin/analytics" ||
    location.startsWith("/admin/analytics/")
  )
    return <Analytics />;
  if (location === "/admin/subscribers") return <Subscribers />;
  if (location === "/admin/media") return <Media />;
  const setting = location.match(
    /^\/admin\/settings\/(whatsapp|currency|fourthwall|links|site)$/,
  );
  if (setting) return <SettingsPage section={setting[1] as any} />;
  return <Dashboard />;
}
