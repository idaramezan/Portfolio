import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { invalidateInternationalProducts } from "@/lib/fourthwall";
import { hydrateShopSettingsFromServer } from "@/lib/store";

type Sync = {
  phase: "catalog" | "images" | "done" | "error";
  error?: string;
  lastImageSync?: string;
  images?: { products: number; stored: number; downloaded: number; updated: number; failed: number };
};

export default function FourthwallSync() {
  const [status, setStatus] = useState<Sync>({ phase: "done" });
  const [starting, setStarting] = useState(false);
  const running = status.phase === "catalog" || status.phase === "images";

  useEffect(() => {
    let active = true;
    async function check() {
      try {
        const response = await fetch("/api/admin/international/image-sync");
        if (!response.ok) throw new Error("Sync status unavailable.");
        const next: Sync = await response.json();
        if (!active) return;
        setStatus(next);
        if (running && next.phase === "done") {
          invalidateInternationalProducts();
          window.dispatchEvent(new Event("drop-catalogue:refresh"));
          void hydrateShopSettingsFromServer().catch(() => {});
        }
      } catch {
        if (active) setStatus({ phase: "error", error: "Could not check sync status." });
      }
    }
    if (!running) void check();
    const timer = running ? window.setInterval(() => void check(), 2000) : undefined;
    return () => { active = false; window.clearInterval(timer); };
  }, [running]);

  return <div className="space-y-2">
    <Button size="sm" variant="outline" disabled={starting || running} onClick={async () => {
      setStarting(true);
      try {
        const response = await fetch("/api/admin/international/refresh", {
          method: "POST",
          headers: { "x-admin-password": sessionStorage.getItem("aida-admin-password") || import.meta.env.VITE_ADMIN_PASSWORD || "" },
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "Could not start sync.");
        setStatus(result);
      } catch (error) {
        setStatus({ phase: "error", error: error instanceof Error ? error.message : "Could not start sync." });
      } finally { setStarting(false); }
    }}>{status.images?.failed ? "Retry failed images" : "Refresh Fourthwall catalog & images"}</Button>
    <div role="status" className="text-xs text-muted-foreground">
      {status.phase === "catalog" && "Syncing product catalog…"}
      {status.phase === "images" && "Syncing product images…"}
      {status.error}
      {status.images && <p>{status.images.products} products · {status.images.stored} already stored · {status.images.downloaded} downloaded · {status.images.updated} updated · {status.images.failed} failed</p>}
      {status.lastImageSync && <p>Last successful image sync: {new Date(status.lastImageSync).toLocaleString()}</p>}
    </div>
  </div>;
}
