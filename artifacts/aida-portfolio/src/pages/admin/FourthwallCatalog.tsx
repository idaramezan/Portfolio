import { useState } from "react";
import { Link } from "wouter";
import AdminLayout from "@/components/admin/AdminLayout";
import { useInternationalProducts } from "@/hooks/use-international";
import { useShopSettings } from "@/hooks/use-shop-settings";
import { loadShopSettings, saveShopSettingsAndWait, type ManagedProduct } from "@/lib/store";
import { fourthwallAdminLabel, fourthwallTypes, localCategoryForType, newLocalPrintOptions, type FourthwallAdminType } from "@/lib/fourthwall-admin";

export default function FourthwallCatalog() {
  const catalog = useInternationalProducts();
  const settings = useShopSettings();
  const [publishedOnly, setPublishedOnly] = useState(false);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [prices, setPrices] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const linked = (products: ManagedProduct[], id: string) => products.find((product) =>
    product.fourthwallProductId === id || product.fourthwallVariants?.some((option) => option.fourthwallProductId === id));
  const save = async (publish: boolean) => {
    setBusy(true);
    try {
      const current = loadShopSettings();
      const products = [...current.printProducts];
      for (const source of catalog.products.filter((product) => selected.includes(product.id))) {
        const existing = linked(products, source.id);
        const regular = existing?.priceMinor ?? existing?.priceUsdCents;
        const price = prices[source.id] === undefined ? regular : Math.round(Number(prices[source.id]) * 100);
        if (publish && (!price || !Number.isSafeInteger(price) || price < 1))
          throw new Error(`Enter a valid Türkiye price for ${source.name}.`);
        if (existing) {
          if (existing.status === "sold_out" && publish) throw new Error(`Update availability for ${source.name} in the local editor first.`);
          products[products.indexOf(existing)] = {
            ...existing, status: publish ? "published" : "draft", available: publish,
            ...(publish ? { priceMinor: price, priceUsdCents: price! } : {}),
          };
        } else if (publish) {
          if (!source.primaryImage?.url) throw new Error(`${source.name} needs a Fourthwall image.`);
          const type = current.fourthwallClassifications?.[source.id];
          if (!type) throw new Error(`Classify ${source.name} before publishing it.`);
          const category = localCategoryForType(type);
          const colorNames = [...new Set(source.variants.flatMap((variant) => variant.attributes?.color?.name || []))];
          const now = new Date().toISOString();
          products.push({
            id: crypto.randomUUID(), kind: "print", name: source.name, description: source.description || "",
            imageUrl: source.primaryImage.url, galleryImages: source.images.map((image) => image.url), dimension: "",
            category, status: "published", available: true,
            maxPerUser: 1, availableInTurkiye: true, availableInternationally: true,
            priceMinor: price, priceUsdCents: price!, priceCurrency: "TRY", createdAt: now,
            useFourthwallPresentation: true, fourthwallProductId: source.id, fourthwallProductUrl: source.externalUrl,
            ...(category === "tshirt" ? { tshirtOptions: { colors: colorNames.map((name) => ({ id: name.trim().toLowerCase(), name, hex: "#d6d1c8", available: true })) } } : {}),
            ...(category === "print" ? { printOptions: newLocalPrintOptions() } : {}),
          });
        }
      }
      await saveShopSettingsAndWait({ ...current, printProducts: products });
      setSelected([]);
      setMessage(publish ? "Selected listings published." : "Selected listings unpublished.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Catalog update failed.");
    } finally { setBusy(false); }
  };
  return <AdminLayout title="Print Catalog">
    <div className="flex flex-wrap gap-4">
      <button aria-pressed={!publishedOnly} onClick={() => setPublishedOnly(false)}>Fourthwall Catalog</button>
      <button aria-pressed={publishedOnly} onClick={() => setPublishedOnly(true)}>Published Products</button>
      <Link href="/admin/product-drops">Product Drops</Link>
      <Link href="/admin/product-relations">Product Relations</Link>
      <Link href="/admin/prints">Manage local catalog</Link>
    </div>
    <label className="my-4 block">Search products <input className="border p-2" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
    <div className="flex flex-wrap gap-3">
      <button className="button-primary" disabled={busy || !selected.length} onClick={() => void save(true)}>Publish / save selected</button>
      <button className="button-link" disabled={busy || !selected.length} onClick={() => void save(false)}>Unpublish selected</button>
    </div>
    <p role="status">{message || (catalog.loading ? "Loading Fourthwall catalog…" : catalog.error ? "Fourthwall catalog unavailable." : "")}</p>
    <ul className="mt-4 divide-y">
      {catalog.products.filter((source) => fourthwallAdminLabel(source, settings.fourthwallClassifications).toLowerCase().includes(query.trim().toLowerCase()) &&
        (!publishedOnly || linked(settings.printProducts, source.id)?.status === "published")).map((source) => {
        const listing = linked(settings.printProducts, source.id);
        return <li className="flex flex-wrap items-center gap-4 py-3" key={source.id}>
          <input type="checkbox" aria-label={`Select ${source.name}`} checked={selected.includes(source.id)} onChange={(event) =>
            setSelected((previous) => event.target.checked ? [...previous, source.id] : previous.filter((id) => id !== source.id))} />
          {source.primaryImage && <img className="h-16 w-16 object-cover" src={source.primaryImage.url} alt="" loading="lazy" />}
          <div><strong>{fourthwallAdminLabel(source, settings.fourthwallClassifications)}</strong><p>{source.available ? "Available on Fourthwall" : "Unavailable on Fourthwall"} · {listing?.status || "Not published"}</p></div>
          <label>Fourthwall type <select className="border p-1" disabled={busy}
            value={settings.fourthwallClassifications?.[source.id] || ""}
            onChange={async (event) => {
              const type = event.target.value as FourthwallAdminType;
              if (!type) return;
              setBusy(true);
              try {
                const current = loadShopSettings();
                await saveShopSettingsAndWait({ ...current, fourthwallClassifications: { ...current.fourthwallClassifications, [source.id]: type } });
                setMessage("Fourthwall type saved.");
              } catch (error) { setMessage(error instanceof Error ? error.message : "Could not save classification."); }
              finally { setBusy(false); }
            }}>
            <option value="" disabled>Unclassified</option>
            {fourthwallTypes.map((type) => <option key={type}>{type}</option>)}
          </select></label>
          <label>Türkiye price (TRY) <input className="w-28 border p-1" type="number" min=".01" step=".01"
            value={prices[source.id] ?? (listing ? String((listing.priceMinor ?? listing.priceUsdCents) / 100) : "")}
            onChange={(event) => setPrices((previous) => ({ ...previous, [source.id]: event.target.value }))} /></label>
          {listing && <Link className="button-link" href={`/admin/prints/${listing.id}`}>Local options &amp; discounts</Link>}
        </li>;
      })}
    </ul>
  </AdminLayout>;
}
