import FourthwallSync from "@/components/admin/FourthwallSync";
import { AdminThumbnail } from "@/components/admin/AdminThumbnail";
import { useState } from "react";
import { Link } from "wouter";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import AdminLayout from "@/components/admin/AdminLayout";
import { useInternationalProducts } from "@/hooks/use-international";
import { useShopSettings } from "@/hooks/use-shop-settings";
import { loadShopSettings, saveShopSettingsAndWait, type ManagedProduct } from "@/lib/store";
import { fourthwallAdminLabel, fourthwallTypes, localCategoryForType, newLocalPrintOptions, type FourthwallAdminType } from "@/lib/fourthwall-admin";

function availability(product: { manualAvailability?: string; variants: { available: boolean; manualAvailability?: string; availabilityKnown?: boolean }[] }, stale: boolean) {
  if (product.manualAvailability === "unavailable") return "Manually disabled";
  if (stale || !product.variants.length || product.variants.some((variant) => variant.availabilityKnown === false)) return "Availability unknown";
  const count = product.variants.filter((variant) => variant.available).length;
  return !count ? "Unavailable" : count < product.variants.length ? "Partially available" : "Available";
}

export default function FourthwallCatalog() {
  const catalog = useInternationalProducts();
  const settings = useShopSettings();
  const [inventoryFilter, setInventoryFilter] = useState("");
  const [publishedOnly, setPublishedOnly] = useState(false);
  const [query, setQuery] = useState("");
  const [format, setFormat] = useState("");
  const [status, setStatus] = useState("");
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
  const visible = catalog.products.filter((product) => !inventoryFilter || availability(product, catalog.error) === inventoryFilter || (inventoryFilter === "Manually disabled" && product.variants.some((variant) => variant.manualAvailability === "unavailable"))).filter((source) => {
    const listing = linked(settings.printProducts, source.id);
    const publication = listing?.status || "unlinked";
    const sourceFormat = settings.fourthwallClassifications?.[source.id] || "unclassified";
    return fourthwallAdminLabel(source, settings.fourthwallClassifications).toLowerCase().includes(query.trim().toLowerCase()) &&
      (!format || sourceFormat === format) &&
      (publishedOnly ? publication === "published" : !status || publication === status);
  });

  return <AdminLayout title="Print Catalog" actions={
    <Button asChild variant="outline" size="sm"><Link href="/admin/prints">Local listings</Link></Button>
  }>
    <div className="mb-4"><FourthwallSync /></div>
    <Tabs value={publishedOnly ? "published" : "catalog"} onValueChange={(value) => setPublishedOnly(value === "published")}>
      <TabsList>
        <TabsTrigger value="catalog" aria-controls="fourthwall-results">Fourthwall Catalog</TabsTrigger>
        <TabsTrigger value="published" aria-controls="fourthwall-results">Published Products</TabsTrigger>
      </TabsList>
    </Tabs>
    <div className="my-4 flex flex-wrap items-center gap-2">
      <Input className="w-full sm:w-64" aria-label="Search products" placeholder="Search products" value={query} onChange={(event) => setQuery(event.target.value)} />
      <select aria-label="Filter by product type" value={format} onChange={(event) => setFormat(event.target.value)}>
        <option value="">All types</option>
        <option value="unclassified">Unclassified</option>
        {fourthwallTypes.map((type) => <option key={type}>{type}</option>)}
      </select>
      {!publishedOnly && <select aria-label="Filter by publication status" value={status} onChange={(event) => setStatus(event.target.value)}>
        <option value="">All statuses</option>
        <option value="published">Published</option>
        <option value="draft">Draft</option>
        <option value="sold_out">Sold out</option>
        <option value="unlinked">Not linked</option>
      </select>}
    </div>
    <div className="mb-4 flex flex-wrap items-center gap-2">
      <Button size="sm" disabled={busy || !selected.length} onClick={() => void save(true)}>Publish / save selected</Button>
      <Button size="sm" variant="outline" disabled={busy || !selected.length} onClick={() => void save(false)}>Unpublish selected</Button>
      <span className="text-xs text-muted-foreground">{visible.length} results · {selected.length} selected</span>
      {selected.length > 0 && <Button variant="ghost" size="sm" disabled={busy} onClick={() => setSelected([])}>Clear selection</Button>}
    </div>
    <div id="fourthwall-results">
      {catalog.fetchedAt && <p className="text-xs text-muted-foreground">Last successful inventory sync: {new Date(catalog.fetchedAt).toLocaleString()}</p>}
      <label>Fourthwall availability <select value={inventoryFilter} onChange={(event) => setInventoryFilter(event.target.value)}><option value="">All</option>{["Available", "Partially available", "Unavailable", "Manually disabled", "Availability unknown"].map((status) => <option key={status}>{status}</option>)}</select></label>
      <p role="status" className="mb-2 text-sm">{busy ? "Saving…" : message || (catalog.loading ? "Loading Fourthwall catalog…" : catalog.error ? "Fourthwall catalog unavailable." : "")}</p>
      {catalog.loading ? <Skeleton className="h-32 w-full" /> : <div className="overflow-hidden rounded-lg border">
        <Table className="admin-listing-table" style={{ minWidth: 960 }}>
          <colgroup>
            <col style={{ width: 36 }} /><col /><col style={{ width: 134 }} />
            <col style={{ width: 116 }} /><col style={{ width: 126 }} />
            <col style={{ width: 112 }} /><col style={{ width: 116 }} /><col style={{ width: 104 }} />
          </colgroup>
          <TableHeader><TableRow>
            <TableHead><input type="checkbox" aria-label="Select all visible products" disabled={!visible.length || busy}
              checked={visible.length > 0 && visible.every((item) => selected.includes(item.id))}
              onChange={(event) => setSelected((previous) => event.target.checked
                ? [...new Set([...previous, ...visible.map((item) => item.id)])]
                : previous.filter((id) => !visible.some((item) => item.id === id)))} /></TableHead>
            <TableHead>Product</TableHead>
            <TableHead>Type</TableHead>
            <TableHead>Fourthwall price</TableHead>
            <TableHead>Türkiye price (TRY)</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Relationship</TableHead>
            <TableHead><span className="sr-only">Actions</span></TableHead>
          </TableRow></TableHeader>
          <TableBody>
            {visible.length === 0 && <TableRow><TableCell colSpan={8}>No products found.</TableCell></TableRow>}
            {visible.map((source) => {
              const listing = linked(settings.printProducts, source.id);
              return <TableRow key={source.id}>
                <TableCell><input type="checkbox" aria-label={`Select ${source.name}`} checked={selected.includes(source.id)} onChange={(event) =>
                  setSelected((previous) => event.target.checked ? [...previous, source.id] : previous.filter((id) => id !== source.id))} /></TableCell>
                <TableCell><div className="flex min-w-0 items-center gap-3">
                  <AdminThumbnail src={source.primaryImage?.url} />
                  <div className="min-w-0"><strong className="block truncate" title={fourthwallAdminLabel(source, settings.fourthwallClassifications)}>{fourthwallAdminLabel(source, settings.fourthwallClassifications)}</strong>
                  <p className="truncate text-xs text-muted-foreground">{availability(source, catalog.error)}{source.manualAvailability === "available" ? " · Manual available" : source.manualAvailability !== "unavailable" && source.variants.some((variant) => variant.manualAvailability && variant.manualAvailability !== "automatic") ? " · Variant override" : ""}</p></div>
                </div></TableCell>
                <TableCell>
          <select aria-label={`Fourthwall type for ${source.name}`} disabled={busy}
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
          </select>
                </TableCell>
                <TableCell>{source.price.formatted}</TableCell>
                <TableCell><Input aria-label={`Türkiye price for ${source.name}`} className="w-24" type="number" min=".01" step=".01"
                  value={prices[source.id] ?? (listing ? String((listing.priceMinor ?? listing.priceUsdCents) / 100) : "")}
                  onChange={(event) => setPrices((previous) => ({ ...previous, [source.id]: event.target.value }))} /></TableCell>
                <TableCell><Badge variant={listing?.status === "published" ? "default" : "secondary"}>
                  {listing?.status === "sold_out" ? "Sold out" : listing?.status === "published" ? "Published" : listing?.status === "draft" ? "Draft" : "Not published"}
                </Badge></TableCell>
                <TableCell>{listing?.fourthwallVariants?.some((variant) => variant.enabled && variant.fourthwallProductId !== listing.fourthwallProductId) ? "Connected" : "Not connected"}</TableCell>
                <TableCell>{listing && <Button asChild size="sm" variant="outline"><Link href={`/admin/prints/${listing.id}`}>Edit listing</Link></Button>}</TableCell>
              </TableRow>;
            })}
          </TableBody>
        </Table>
      </div>}
    </div>
  </AdminLayout>;
}
