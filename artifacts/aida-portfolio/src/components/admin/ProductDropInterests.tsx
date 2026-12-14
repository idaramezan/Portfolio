import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/table";
import { useState } from "react";
import type { ManagedProduct } from "@/lib/store";

export type DropInterest = {
  drop_id: string;
  image_url: string | null;
  email: string;
  product_id: string | null;
  product_title: string | null;
  drop_name: string;
  format: string | null;
  country: string | null;
  subscribed_at: string;
  newsletter_status: string;
  delivery_status: string;
  admin_status: string | null;
  new_subscriber: boolean | null;
};

const filters = ["product_title", "drop_name", "country", "newsletter_status", "delivery_status"] as const;
const labels = ["Product", "Product Drop", "Country", "Newsletter", "Release delivery"];
const columns = ["email", "product_title", "format", "drop_name", "country", "subscribed_at", "newsletter_status", "delivery_status", "admin_status"] as const;
const headers = ["Email", "Product", "Format", "Product Drop", "Country", "Signup date", "Newsletter", "Release delivery", "Admin email"];
const value = (entry: DropInterest, key: typeof columns[number]) =>
  entry[key] || (key === "product_title" ? "General drop interest" : "");
const csv = (text: string) => {
  const safe = /^[\s\uFEFF]*[=+@-]|^[\t\r\n]/.test(text) ? "'" + text : text;
  return '"' + safe.replaceAll('"', '""') + '"';
};

export default function ProductDropInterests({ interests, products }: {
  interests: DropInterest[];
  products: ManagedProduct[];
}) {
  const [query, setQuery] = useState("");
  const [newest, setNewest] = useState(true);
  const [selected, setSelected] = useState<Partial<Record<typeof filters[number], string>>>({});
  const collectors = new Map(interests.map((entry) => [entry.email, entry]));
  const deliveries = new Map(interests.map((entry) => [JSON.stringify([entry.drop_id, entry.email]), entry]));
  const demand = products.map((product) => ({
    product,
    count: new Set(interests.filter((entry) => entry.product_id === product.id).map((entry) => entry.email)).size,
  })).sort((first, second) => second.count - first.count || first.product.name.localeCompare(second.product.name));
  const visible = interests.filter((entry) =>
    columns.some((key) => value(entry, key).toLowerCase().includes(query.trim().toLowerCase())) &&
    filters.every((key) => !selected[key] || selected[key] === value(entry, key)))
    .sort((first, second) => (Date.parse(second.subscribed_at) - Date.parse(first.subscribed_at)) * (newest ? 1 : -1));
  return <>
    <h2 className="font-serif text-2xl">Overview</h2>
    <p>{collectors.size} unique collectors · {interests.filter((entry) => entry.product_id).length} product interests · {new Set(interests.filter((entry) => entry.new_subscriber).map((entry) => entry.email)).size} new newsletter subscribers</p>
    <p>{["pending", "sent", "failed", "sending", "ineligible", "needs review"].map((status) =>
      `${[...deliveries.values()].filter((entry) => entry.delivery_status === status).length} ${status}`).join(" · ")}</p>
    <h2 className="mt-5 font-serif text-2xl">Most anticipated products</h2>
    <p className="text-sm text-ink/60">Registered interest, not confirmed orders.</p>
    <ul className="my-3 max-w-xl space-y-2">
      {demand.map(({ product, count }) => {
        const percent = collectors.size ? Math.round(count * 100 / collectors.size) : 0;
        return <li className="flex items-center gap-3" key={product.id}>
          {product.imageUrl && <img className="h-10 w-10 object-cover" src={product.imageUrl} alt="" loading="lazy" />}
          <div className="flex-1"><p>{product.name} · {count} ({percent}%)</p>
            <progress className="w-full accent-green" max={100} value={percent} aria-label={`${product.name}: ${percent}% of collectors`} /></div>
        </li>;
      })}
    </ul>
    <h2 className="mt-5 font-serif text-2xl">Subscribers &amp; Interests</h2>
    <div className="my-3 flex flex-wrap gap-2">
      <input className="border p-2" aria-label="Search interests" placeholder="Search interests" value={query} onChange={(event) => setQuery(event.target.value)} />
      <select className="border p-2" aria-label="Sort by registration date" value={newest ? "newest" : "oldest"} onChange={(event) => setNewest(event.target.value === "newest")}>
        <option value="newest">Newest first</option><option value="oldest">Oldest first</option>
      </select>
      {filters.map((key, index) => <select key={key} className="border p-2" aria-label={labels[index]} value={selected[key] || ""} onChange={(event) => setSelected({ ...selected, [key]: event.target.value })}>
        <option value="">All: {labels[index]}</option>
        {[...new Set(interests.map((entry) => value(entry, key)).filter(Boolean))].sort().map((option) => <option key={option}>{option}</option>)}
      </select>)}
      <button className="button-link" disabled={!visible.length} onClick={() => {
        const body = [headers.map(csv).join(","), ...visible.map((entry) => columns.map((key) => csv(value(entry, key))).join(","))].join("\r\n");
        const url = URL.createObjectURL(new Blob([body], { type: "text/csv;charset=utf-8" }));
        const link = document.createElement("a");
        link.href = url; link.download = "product-drop-interests.csv"; link.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      }}>Export filtered CSV</button>
    </div>
    <div className="overflow-x-auto"><Table className="w-full text-left text-sm">
      <TableHeader><TableRow>{headers.map((header) => <TableHead className="p-2" key={header}>{header}</TableHead>)}</TableRow></TableHeader>
      <TableBody>{visible.map((entry) => <TableRow className="border-t" key={JSON.stringify([entry.drop_id, entry.email, entry.product_id])}>
        {columns.map((key) => <TableCell className="p-2" key={key}>
          {key === "product_title" && entry.image_url && <img src={entry.image_url} alt="" loading="lazy" className="mr-2 inline-block h-8 w-8 object-cover" />}
          {key === "subscribed_at" ? new Date(entry.subscribed_at).toLocaleString() : value(entry, key) || "—"}
        </TableCell>)}
      </TableRow>)}</TableBody>
    </Table></div>
  </>;
}
