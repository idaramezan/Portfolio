import { Badge } from "@/components/ui/badge";
import type { InternationalProduct } from "@/lib/fourthwall";
import { invalidateInternationalProducts } from "@/lib/fourthwall";

export type AvailabilityMode = "automatic" | "available" | "unavailable";
export type AvailabilityEdit = { productId: string; variantId?: string; mode: AvailabilityMode };
export type AvailabilityEdits = Record<string, AvailabilityEdit>;

export function stageAvailability(edits: AvailabilityEdits, edit: AvailabilityEdit) {
  return { ...edits, [availabilityKey(edit.productId, edit.variantId)]: edit };
}
function availabilityKey(productId: string, variantId = "") {
  return `${productId}:${variantId}`;
}

export function refreshAvailability() {
  invalidateInternationalProducts();
  window.dispatchEvent(new Event("drop-catalogue:refresh"));
}

export async function saveAvailability(edits: AvailabilityEdits) {
  const availability = Object.values(edits);
  if (!availability.length) return;
  const response = await fetch("/api/admin/fourthwall-availability", {
    method: "PUT",
    headers: { "Content-Type": "application/json", "x-admin-password": sessionStorage.getItem("aida-admin-password") || "" },
    body: JSON.stringify({ availability }),
  });
  if (!response.ok) throw new Error((await response.json()).error || "Could not save availability.");
  refreshAvailability();
}

export default function FourthwallAvailabilityControl({
  productId, product, edits, onChange, disabled,
}: {
  productId: string;
  product?: InternationalProduct;
  edits: AvailabilityEdits;
  onChange: (edit: AvailabilityEdit) => void;
  disabled?: boolean;
}) {
  const mode = edits[availabilityKey(productId)]?.mode ?? product?.manualAvailability ?? "automatic";
  const status = mode === "unavailable" ? "Manually disabled" : product?.available
    ? product.variants.some((variant) => !variant.available) ? "Partially available" : "Available"
    : product?.soldOut ? "Unavailable" : "Availability unknown";
  const selector = (label: string, value: AvailabilityMode, variantId?: string) => (
    <label className="grid min-w-0 gap-1 text-xs">
      {label}
      <select className="w-full" disabled={disabled} value={value}
        onChange={(event) => onChange({ productId, variantId, mode: event.target.value as AvailabilityMode })}>
        <option value="automatic">Automatic</option>
        <option value="available">Available</option>
        <option value="unavailable">Unavailable</option>
      </select>
    </label>
  );
  return (
    <div className="mt-2 space-y-2">
      <Badge variant="outline" className={status === "Available" ? "text-green-800" : mode === "unavailable" ? "text-amber-800" : undefined}>{status}</Badge>
      {selector("Fourthwall availability", mode)}
      {!!product?.variants.length && <details>
        <summary className="cursor-pointer text-xs">Manage variant availability</summary>
        <div className="mt-2 grid gap-2">
          {product.variants.map((variant) => <div key={variant.id}>
            {selector(variant.name, edits[availabilityKey(productId, variant.id)]?.mode ?? variant.manualAvailability ?? "automatic", variant.id)}
          </div>)}
        </div>
      </details>}
    </div>
  );
}
