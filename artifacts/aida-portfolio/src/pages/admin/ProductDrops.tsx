import { AdminThumbnail } from "@/components/admin/AdminThumbnail";
import { useEffect, useState } from "react";
import { Link } from "wouter";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import AdminLayout from "@/components/admin/AdminLayout";
import ProductDropInterests, { type DropInterest } from "@/components/admin/ProductDropInterests";
import { useShopSettings } from "@/hooks/use-shop-settings";
import type { ProductDrop } from "@/hooks/use-product-drops";

const blank: ProductDrop = { id: "", name: "", description: "", release_at: "", status: "draft", product_ids: [] };
const istanbulInput = (value: string) => new Date(Date.parse(value) + 10800000).toISOString().slice(0, 16);

async function request(path = "", body?: unknown) {
  const response = await fetch(`/api/admin/product-drops${path}`, {
    method: body ? "PUT" : "GET",
    headers: { "Content-Type": "application/json", "x-admin-password": sessionStorage.getItem("aida-admin-password") || "" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "Unable to save or load Product Drops.");
  return result;
}

export default function ProductDrops({ allInterests = false }: { allInterests?: boolean }) {
  const { printProducts } = useShopSettings();
  const [drops, setDrops] = useState<ProductDrop[]>([]);
  const [draft, setDraft] = useState(blank);
  const [message, setMessage] = useState("");
  const [assignmentQuery, setAssignmentQuery] = useState("");
  const [saving, setSaving] = useState(false);
  const [interests, setInterests] = useState<DropInterest[]>([]);
  const refresh = async () => setDrops((await request()).drops);
  useEffect(() => {
    void request().then(({ drops: loaded }: { drops: ProductDrop[] }) => {
      setDrops(loaded);
      const selected = loaded.find((drop) => drop.id === new URLSearchParams(window.location.search).get("drop"));
      if (selected) setDraft({ ...selected, release_at: istanbulInput(selected.release_at) });
    }).catch((error) => setMessage(error.message));
  }, []);
  useEffect(() => {
    let active = true;
    setInterests([]);
    if (allInterests || draft.id) void request(allInterests ? "/interests" : `/${draft.id}/interests`)
      .then((result) => { if (active) setInterests(result.interests); })
      .catch((error) => { if (active) setMessage(error.message); });
    return () => { active = false; };
  }, [draft.id, allInterests]);
  if (allInterests) return <AdminLayout title="Product Drops · Subscribers &amp; Interests">
    <Link href="/admin/product-drops" className="button-link mb-4">All Drops</Link>
    {message && <p role="alert">{message}</p>}
    <ProductDropInterests interests={interests} products={printProducts.filter((product) => drops.some((drop) => drop.product_ids.includes(product.id)))} />
  </AdminLayout>;
  return (
    <AdminLayout title="Product Drops" actions={
      <Button asChild size="sm" variant="outline"><Link href="/admin/product-drops/interests">Subscribers &amp; Interests</Link></Button>
    }>
      <p className="mb-4 text-muted-foreground">Drops restrict purchases on Aeda Art only. Cancelled drops keep assigned products locked. Manage any separate Fourthwall storefront availability on Fourthwall.</p>
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
      <div className="min-w-0 overflow-hidden rounded-lg border">
        <Table className="min-w-[540px]">
          <TableHeader><TableRow>
            <TableHead>Name</TableHead>
            <TableHead>Release (Istanbul)</TableHead>
            <TableHead>Products</TableHead>
            <TableHead>Status</TableHead>
            <TableHead><span className="sr-only">Actions</span></TableHead>
          </TableRow></TableHeader>
          <TableBody>
            {drops.length === 0 && <TableRow><TableCell colSpan={5}>No Product Drops to display.</TableCell></TableRow>}
            {drops.map((drop) => {
              const status = drop.status === "published"
                ? Date.parse(drop.release_at) > Date.now() ? "Upcoming" : "Released"
                : drop.status === "cancelled" ? "Cancelled" : "Draft";
              return <TableRow key={drop.id} data-state={draft.id === drop.id ? "selected" : undefined}>
                <TableCell className="font-medium">{drop.name}</TableCell>
                <TableCell>{new Date(drop.release_at).toLocaleString("en-GB", { timeZone: "Europe/Istanbul" })}</TableCell>
                <TableCell>{drop.product_ids.length}</TableCell>
                <TableCell><Badge variant={status === "Released" ? "default" : "secondary"}>{status}</Badge></TableCell>
                <TableCell><Button size="sm" variant="outline" onClick={() => setDraft({ ...drop, release_at: istanbulInput(drop.release_at) })}>Edit</Button></TableCell>
              </TableRow>;
            })}
          </TableBody>
        </Table>
      </div>
      <form className="grid min-w-0 gap-4 rounded-lg border bg-card p-4" onSubmit={async (event) => {
        event.preventDefault();
        setSaving(true);
        try {
          await request("", { ...draft, releaseAt: new Date(`${draft.release_at}:00+03:00`).toISOString(), productIds: draft.product_ids });
          await refresh();
          setMessage("Drop saved.");
          setDraft(blank);
        } catch (error) {
          setMessage(error instanceof Error ? error.message : "Save failed.");
        } finally {
          setSaving(false);
        }
      }}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2>{draft.id ? "Edit Product Drop" : "Create Product Drop"}</h2>
          {draft.id && <Button type="button" size="sm" variant="outline" onClick={() => setDraft(blank)}>New drop</Button>}
        </div>
        <label>Name <Input className="mt-1" required maxLength={160} value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} /></label>
        <label>Public description <Textarea className="mt-1" maxLength={2000} value={draft.description} onChange={(event) => setDraft({ ...draft, description: event.target.value })} /></label>
        <label>Release date and time (Europe/Istanbul) <Input className="mt-1" type="datetime-local" required value={draft.release_at} onChange={(event) => setDraft({ ...draft, release_at: event.target.value })} /></label>
        <label>Status <select value={draft.status} onChange={(event) => setDraft({ ...draft, status: event.target.value as ProductDrop["status"] })}>
          <option value="draft">Draft — does not restrict purchases</option>
          <option value="published">Published — purchases open at release</option>
          <option value="cancelled">Cancelled — purchases stay locked</option>
        </select></label>
        <fieldset className="min-w-0 rounded-md border p-3">
          <legend className="px-1 font-medium">Product assignments ({draft.product_ids.length})</legend>
          <Input className="mb-2" aria-label="Search eligible listings" placeholder="Search published listings" value={assignmentQuery} onChange={(event) => setAssignmentQuery(event.target.value)} />
          <div className="max-h-48 divide-y overflow-auto">
          {printProducts.filter((product) => product.status === "published" && (product.fourthwallProductId || product.fourthwallVariantGroupEnabled) && product.name.toLowerCase().includes(assignmentQuery.trim().toLowerCase())).map((product) =>
            <label className="flex items-center gap-2 py-2" key={product.id}><input type="checkbox" checked={draft.product_ids.includes(product.id)} onChange={(event) => setDraft({
              ...draft,
              product_ids: event.target.checked ? [...draft.product_ids, product.id] : draft.product_ids.filter((id) => id !== product.id),
            })} /> <AdminThumbnail compact src={product.imageUrl} /><span className="min-w-0 truncate" title={product.name}>{product.name}</span></label>,
          )}
          </div>
        </fieldset>
        <Button type="submit" className="justify-self-start" disabled={saving}>{saving ? "Saving…" : "Save Product Drop"}</Button>
      </form>
      </div>
      {draft.id && <section className="mt-6">
        <ProductDropInterests key={draft.id} interests={interests} products={printProducts.filter((product) => drops.find((drop) => drop.id === draft.id)?.product_ids.includes(product.id))} />
        <h2 className="mt-5 font-serif text-2xl">Notifications</h2>
        <details className="my-4"><summary>Preview release notification</summary>
          <p>It's here! Orders are now open.</p><p>The piece you've been waiting for is now available.</p><p>Explore the release → Aeda Art</p>
        </details>
        <button className="button-link" onClick={async () => {
          if (!window.confirm("Send the release email to eligible subscribers who have not already received it?")) return;
          try {
            const result = await request(`/${draft.id}/send`, {});
            setMessage(`${result.sent} release emails sent.`);
            setInterests((await request(`/${draft.id}/interests`)).interests);
          } catch (error) { setMessage(error instanceof Error ? error.message : "Send failed."); }
        }}>Send release notification</button>
      </section>}
      <p role="status">{message}</p>
    </AdminLayout>
  );
}
