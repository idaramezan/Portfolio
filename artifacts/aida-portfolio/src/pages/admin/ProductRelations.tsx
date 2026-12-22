import FourthwallAvailabilityControl, { stageAvailability, type AvailabilityEdits, refreshAvailability } from "@/components/admin/FourthwallAvailabilityControl";
import { AdminThumbnail } from "@/components/admin/AdminThumbnail";
import { Button } from "@/components/ui/button";
import { useEffect, useState } from "react";
import { GripVertical } from "lucide-react";
import { Link } from "wouter";
import AdminLayout from "@/components/admin/AdminLayout";
import { useInternationalProducts } from "@/hooks/use-international";
import { useShopSettings } from "@/hooks/use-shop-settings";
import { hydrateShopSettingsFromServer } from "@/lib/store";
import { fourthwallTypes } from "@/lib/fourthwall-admin";
import type { InternationalProduct } from "@/lib/fourthwall";

export default function ProductRelations() {
  const { products, loading, error } = useInternationalProducts();
  const settings = useShopSettings();
  const types = settings.fourthwallClassifications || {};
  const [changes, setChanges] = useState<Record<string, string | null>>({});
  const [dragged, setDragged] = useState<string>();
  const [picker, setPicker] = useState<string>();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("");
  const [primarySearch, setPrimarySearch] = useState("");
  const [relationFilter, setRelationFilter] = useState("");
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const [availability, setAvailability] = useState<AvailabilityEdits>({});
  const pending = Object.keys(changes).length + Object.keys(availability).length;
  useEffect(() => {
    if (!pending) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ""; };
    const guard = (event: MouseEvent) => {
      const link = (event.target as HTMLElement).closest("a[href]");
      if (link && !window.confirm("Leave with unsaved product relations?")) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    window.addEventListener("beforeunload", warn);
    document.addEventListener("click", guard, true);
    return () => {
      window.removeEventListener("beforeunload", warn);
      document.removeEventListener("click", guard, true);
    };
  }, [pending]);
  const byId = new Map(products.map((product) => [product.id, product]));
  const rows = settings.printProducts.filter((listing) =>
    listing.status === "published" && (listing.category || "print") === "print" && listing.fourthwallProductId,
  ).map((listing) => {
    const primaryId = listing.fourthwallProductId!;
    const variants = listing.fourthwallVariants || [];
    const primaryFormat = variants.find((entry) => entry.enabled && entry.fourthwallProductId === primaryId)?.variantType ||
      types[primaryId]?.toLowerCase();
    const expected = primaryFormat === "poster" ? "Framed" : primaryFormat === "framed" ? "Poster" : undefined;
    const original = variants.find((entry) => entry.id === "related-format")?.fourthwallProductId || null;
    const target = listing.id in changes ? changes[listing.id] : original;
    const advanced = variants.filter((entry) => entry.enabled && entry.fourthwallProductId !== primaryId && entry.id !== "related-format");
    return { listing, primaryId, expected, original, target, advanced };
  });
  const used = new Set(settings.printProducts.flatMap((listing) => [
    listing.fourthwallProductId,
    ...(listing.fourthwallVariants || []).filter((entry) => !(listing.id in changes && entry.id === "related-format")).map((entry) => entry.fourthwallProductId),
    changes[listing.id],
  ]));
  const unused = products.filter((product) => !used.has(product.id)).sort((first, second) =>
    Number(types[second.id] === "Framed") - Number(types[first.id] === "Framed"),
  );
  const visible = unused.filter((product) =>
    (!filter || types[product.id] === filter) && product.name.toLowerCase().includes(search.trim().toLowerCase()));
  const connected = (row: (typeof rows)[number]) => Boolean(row.target || row.advanced.length);
  const update = (row: (typeof rows)[number], target: string | null) => {
    if (saving || (target && (!row.expected || types[target] !== row.expected || used.has(target) ||
      row.advanced.some((entry) => entry.variantType === row.expected!.toLowerCase())))) return;
    setChanges((previous) => {
      const next = { ...previous };
      if (target === row.original) delete next[row.listing.id];
      else next[row.listing.id] = target;
      return next;
    });
    setPicker(undefined);
    setMessage("");
  };
  const availabilityControl = (id: string) => <FourthwallAvailabilityControl productId={id} product={byId.get(id)} edits={availability} disabled={saving}
    onChange={(edit) => setAvailability((current) => stageAvailability(current, edit))} />;
  const card = (product: InternationalProduct | undefined, title: string, format?: string) => (
    <div className="flex min-w-0 items-center gap-2">
      <AdminThumbnail compact src={product?.primaryImage?.url} />
      <span className="min-w-0 break-words"><strong className="block text-sm">{product?.name || title}</strong>
        <small>{format || "Unclassified"}{product ? ` · ${product.price.formatted}` : ""} · {error || !product || product.variants.some((variant) => variant.availabilityKnown === false)
          ? "Availability unknown" : product.soldOut ? "Sold out" : product.variants.some((variant) => !variant.available) ? "Partially available" : "Available"}</small></span>
    </div>
  );
  return <AdminLayout title="Product Relations" actions={<Button asChild variant="outline" size="sm"><Link href="/admin/print-catalog">Print Catalog</Link></Button>}>
    <div className="sticky top-12 z-10 mb-4 flex flex-wrap items-center gap-3 rounded-lg border bg-background p-3">
      <span>{rows.filter(connected).length} of {rows.length} products connected</span>
      <Button size="sm" className="sm:ml-auto" disabled={!pending || saving} onClick={async () => {
        setSaving(true);
        try {
          const response = await fetch("/api/admin/product-relations", {
            method: "PUT",
            headers: { "Content-Type": "application/json", "x-admin-password": sessionStorage.getItem("aida-admin-password") || "" },
            body: JSON.stringify({ availability: Object.values(availability), changes: rows.filter((row) => row.listing.id in changes).map((row) => ({
              id: row.listing.id, target: row.target, previous: row.original,
            })) }),
          });
          const result = await response.json();
          if (!response.ok) throw new Error(result.error || "Could not save changes.");
          await hydrateShopSettingsFromServer();
          refreshAvailability();
          setChanges({});
          setAvailability({});
          setMessage("Relationships saved.");
        } catch (reason) { setMessage(reason instanceof Error ? reason.message : "Could not save changes."); }
        finally { setSaving(false); }
      }}>Save changes ({pending})</Button>
      <Button variant="outline" size="sm" disabled={!pending || saving} onClick={() => { setChanges({}); setAvailability({}); setMessage(""); }}>Discard changes</Button>
    </div>
    <p role="status">{message || (loading ? "Loading Fourthwall catalog…" : error ? "Fourthwall catalog unavailable." : "")}</p>
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <section className="min-w-0 rounded-lg border p-3">
        <div className="mb-3 flex flex-wrap gap-2">
          <input className="min-w-0 rounded border p-2" aria-label="Search published products" placeholder="Search published products" value={primarySearch} onChange={(event) => setPrimarySearch(event.target.value)} />
          <select className="rounded border p-2" aria-label="Relationship status" value={relationFilter} onChange={(event) => setRelationFilter(event.target.value)}>
            <option value="">All products</option><option value="yes">Connected</option><option value="no">Not connected</option>
          </select>
        </div>
        <div className="mb-2 grid grid-cols-2 gap-3 border-y bg-muted px-2 py-2"><h2>Products</h2><h2>Relations</h2></div>
        <div className="space-y-2">
          {rows.filter((row) => row.listing.name.toLowerCase().includes(primarySearch.trim().toLowerCase()) &&
            (!relationFilter || connected(row) === (relationFilter === "yes"))).map((row) => {
            const compatible = row.expected && !row.advanced.some((entry) => entry.variantType === row.expected!.toLowerCase());
            const highlighted = Boolean(compatible && dragged && types[dragged] === row.expected && !row.target);
            return <div key={row.listing.id} className="grid grid-cols-2 gap-3">
              <div className="min-w-0 rounded border border-ink/15 bg-paper p-3">
                {card(byId.get(row.primaryId), row.listing.name, types[row.primaryId] || (row.expected === "Framed" ? "Poster" : row.expected === "Poster" ? "Framed" : undefined))}
                {availabilityControl(row.primaryId)}
                <small>{connected(row) ? "Connected" : "Not connected"}{row.listing.id in changes ? " · Unsaved" : ""}</small>
              </div>
              <div className={`min-w-0 rounded border p-3 ${highlighted ? "border-green bg-green/10" : connected(row) ? "border-green/30 bg-green/5" : "border-dashed border-ink/25"}`}
                onDragOver={(event) => { if (highlighted) event.preventDefault(); }}
                onDrop={(event) => { event.preventDefault(); if (highlighted && dragged) update(row, dragged); setDragged(undefined); }}>
                {row.target ? <>
                  {card(byId.get(row.target), "Linked Fourthwall item", types[row.target] || row.expected)}
                  {availabilityControl(row.target)}
                  <button disabled={saving} className="button-link text-xs" onClick={() => update(row, null)}>Disconnect</button>
                </> : compatible ? <button disabled={saving} className="w-full text-left text-sm" onClick={() => setPicker(picker === row.listing.id ? undefined : row.listing.id)}>
                  Drop {row.expected!.toLowerCase()} product here <small className="block">or click to choose</small>
                </button> : <Link className="button-link text-xs" href={`/admin/prints/${row.listing.id}`}>{row.expected ? "Manage advanced mappings" : "Classify in Print Catalog"}</Link>}
                {row.advanced.map((entry) => <div key={entry.id} className="mt-2">{card(byId.get(entry.fourthwallProductId), entry.label, types[entry.fourthwallProductId] || entry.variantType)}{availabilityControl(entry.fourthwallProductId)}</div>)}
                {picker === row.listing.id && <div className="mt-2 max-h-48 space-y-2 overflow-auto">
                  <input className="w-full rounded border p-1" aria-label="Search compatible products" placeholder="Search compatible products" onChange={(event) => setSearch(event.target.value)} value={search} />
                  {unused.filter((item) => types[item.id] === row.expected && item.name.toLowerCase().includes(search.toLowerCase()))
                    .map((item) => <button className="block w-full text-left" key={item.id} onClick={() => update(row, item.id)}>{card(item, item.name, types[item.id])}</button>)}
                </div>}
              </div>
            </div>;
          })}
        </div>
      </section>
      <aside className="min-w-0 rounded border border-ink/15 bg-paper p-3 lg:sticky lg:top-32">
        <h2>Unconnected Fourthwall Items</h2>
        <input className="my-2 w-full rounded border p-2" aria-label="Search Fourthwall items" placeholder="Search Fourthwall items" value={search} onChange={(event) => setSearch(event.target.value)} />
        <select className="mb-2 w-full rounded border p-2" aria-label="Filter by format" value={filter} onChange={(event) => setFilter(event.target.value)}>
          <option value="">All formats</option>{fourthwallTypes.map((type) => <option key={type} value={type}>{type === "Framed" ? "Framed products only" : type}</option>)}
        </select>
        <div className="max-h-[60vh] space-y-2 overflow-auto">
          {visible.map((item) => <div key={item.id} draggable={!saving && (types[item.id] === "Poster" || types[item.id] === "Framed")}
            onDragStart={(event) => { event.dataTransfer.setData("text/plain", item.id); event.dataTransfer.effectAllowed = "move"; setDragged(item.id); }}
            onDragEnd={() => setDragged(undefined)}
            className={`flex items-center gap-2 rounded border border-ink/15 bg-paper p-2 ${dragged === item.id ? "opacity-50" : ""}`}>
            {(types[item.id] === "Poster" || types[item.id] === "Framed") && <GripVertical size={16} className="shrink-0 cursor-grab" aria-hidden="true" />}
            {card(item, item.name, types[item.id])}
          </div>)}
        </div>
      </aside>
    </div>
  </AdminLayout>;
}
