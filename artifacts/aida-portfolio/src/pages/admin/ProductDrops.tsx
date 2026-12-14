import { useEffect, useState } from "react";
import AdminLayout from "@/components/admin/AdminLayout";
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

export default function ProductDrops() {
  const { printProducts } = useShopSettings();
  const [drops, setDrops] = useState<ProductDrop[]>([]);
  const [draft, setDraft] = useState(blank);
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const [interests, setInterests] = useState<Array<{ email: string; delivery_status: string; subscribed_at: string }>>([]);
  const refresh = async () => setDrops((await request()).drops);
  useEffect(() => { void refresh().catch((error) => setMessage(error.message)); }, []);
  useEffect(() => {
    let active = true;
    setInterests([]);
    if (draft.id) void request(`/${draft.id}/interests`)
      .then((result) => { if (active) setInterests(result.interests); })
      .catch((error) => { if (active) setMessage(error.message); });
    return () => { active = false; };
  }, [draft.id]);
  return (
    <AdminLayout title="Product Drops">
      <p className="mb-4">Drops restrict purchases on Aeda Art only. Cancelled drops keep assigned products locked. Manage any separate Fourthwall storefront availability on Fourthwall.</p>
      <button className="button-link" onClick={() => setDraft(blank)}>Create Product Drop</button>
      <ul className="my-4 space-y-2">
        {drops.map((drop) => <li key={drop.id}><button className="button-link" onClick={() => setDraft({ ...drop, release_at: istanbulInput(drop.release_at) })}>
          {drop.name} · {drop.product_ids.length} products · {drop.status === "published" ? (Date.parse(drop.release_at) > Date.now() ? "Upcoming" : "Released") : drop.status}
          {" · "}{new Date(drop.release_at).toLocaleString("en-GB", { timeZone: "Europe/Istanbul" })}
        </button></li>)}
      </ul>
      <form className="grid max-w-2xl gap-4 border border-ink/15 p-5" onSubmit={async (event) => {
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
        <label>Name <input required maxLength={160} value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} /></label>
        <label>Public description <textarea maxLength={2000} value={draft.description} onChange={(event) => setDraft({ ...draft, description: event.target.value })} /></label>
        <label>Release date and time (Europe/Istanbul) <input type="datetime-local" required value={draft.release_at} onChange={(event) => setDraft({ ...draft, release_at: event.target.value })} /></label>
        <label>Status <select value={draft.status} onChange={(event) => setDraft({ ...draft, status: event.target.value as ProductDrop["status"] })}>
          <option value="draft">Draft — does not restrict purchases</option>
          <option value="published">Published — purchases open at release</option>
          <option value="cancelled">Cancelled — purchases stay locked</option>
        </select></label>
        <fieldset><legend>Published Fourthwall listings</legend>
          {printProducts.filter((product) => product.status === "published" && (product.fourthwallProductId || product.fourthwallVariantGroupEnabled)).map((product) =>
            <label className="block" key={product.id}><input type="checkbox" checked={draft.product_ids.includes(product.id)} onChange={(event) => setDraft({
              ...draft,
              product_ids: event.target.checked ? [...draft.product_ids, product.id] : draft.product_ids.filter((id) => id !== product.id),
            })} /> {product.name}</label>,
          )}
        </fieldset>
        <button className="button-primary" disabled={saving}>Save Product Drop</button>
      </form>
      {draft.id && <section className="mt-6">
        <h2>{interests.length} interested subscribers</h2>
        <ul>{interests.map((entry) => <li key={entry.email}>{entry.email} · {entry.delivery_status} · {new Date(entry.subscribed_at).toLocaleDateString()}</li>)}</ul>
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
