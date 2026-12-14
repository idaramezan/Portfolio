import { useEffect, useState } from "react";
import { invalidateInternationalProducts } from "@/lib/fourthwall";
import { hydrateShopSettingsFromServer } from "@/lib/store";

let refreshedSchedule: string | undefined;

export type ProductDrop = {
  id: string;
  name: string;
  description: string;
  status: "draft" | "published" | "cancelled";
  release_at: string;
  product_ids: string[];
  fourthwall_ids?: string[];
  fourthwall_listings?: { id: string; listingId: string; format?: string }[];
};

export function useProductDrops() {
  const [drops, setDrops] = useState<ProductDrop[]>([]);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const controller = new AbortController();
    let basis = { server: Date.now(), local: performance.now() };
    let nextRelease = Infinity;
    const sync = async () => {
      try {
        const response = await fetch("/api/product-drops", { signal: controller.signal });
        if (!response.ok || controller.signal.aborted) return;
        const result = await response.json();
        const schedule = JSON.stringify(result.drops.map((drop: ProductDrop) => [drop.id, drop.status, drop.release_at, drop.product_ids, drop.fourthwall_ids]).sort());
        if (schedule !== refreshedSchedule) {
          refreshedSchedule = schedule;
          invalidateInternationalProducts();
          window.dispatchEvent(new Event("drop-catalogue:refresh"));
          void hydrateShopSettingsFromServer().catch(() => { refreshedSchedule = undefined; });
        }
        basis = { server: result.serverNow, local: performance.now() };
        nextRelease = Math.min(Infinity, ...result.drops
          .filter((drop: ProductDrop) => drop.status === "published")
          .map((drop: ProductDrop) => Date.parse(drop.release_at))
          .filter((timestamp: number) => timestamp > result.serverNow));
        setDrops(result.drops);
        setNow(result.serverNow);
      } catch {
        // Checkout still validates against the database.
      }
    };
    void sync();
    const refresh = window.setInterval(sync, 5000);
    const tick = window.setInterval(() => {
      const current = basis.server + performance.now() - basis.local;
      setNow(current);
      if (current >= nextRelease) {
        nextRelease = Infinity;
        void sync();
      }
    }, 1000);
    return () => {
      controller.abort();
      clearInterval(refresh);
      clearInterval(tick);
    };
  }, []);
  return {
    now,
    known: (productId: string) => drops.find((drop) =>
      drop.product_ids.includes(productId) || drop.fourthwall_ids?.includes(productId)),
    find: (productId: string) => drops.find((drop) =>
      (drop.product_ids.includes(productId) || drop.fourthwall_ids?.includes(productId)) &&
      (drop.status === "cancelled" || Date.parse(drop.release_at) > now)),
  };
}
