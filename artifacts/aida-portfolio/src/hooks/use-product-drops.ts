import { useEffect, useState } from "react";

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
    const sync = async () => {
      try {
        const response = await fetch("/api/product-drops", { signal: controller.signal });
        if (!response.ok || controller.signal.aborted) return;
        const result = await response.json();
        basis = { server: result.serverNow, local: performance.now() };
        setDrops(result.drops);
        setNow(result.serverNow);
      } catch {
        // Checkout still validates against the database.
      }
    };
    void sync();
    const refresh = window.setInterval(sync, 30000);
    const tick = window.setInterval(() => setNow(basis.server + performance.now() - basis.local), 1000);
    return () => {
      controller.abort();
      clearInterval(refresh);
      clearInterval(tick);
    };
  }, []);
  return {
    now,
    find: (productId: string) => drops.find((drop) =>
      (drop.product_ids.includes(productId) || drop.fourthwall_ids?.includes(productId)) &&
      (drop.status === "cancelled" || Date.parse(drop.release_at) > now)),
  };
}
