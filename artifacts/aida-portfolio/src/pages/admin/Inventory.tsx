import { AdminThumbnail } from "@/components/admin/AdminThumbnail";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useState } from "react";
import AdminLayout from "@/components/admin/AdminLayout";
import { StatusBadge } from "@/components/admin/AdminUI";
import { loadShopSettings, saveShopSettings } from "@/lib/store";
export default function Inventory() {
  const [query, setQuery] = useState("");
  const [s, setS] = useState(loadShopSettings());
  const save = (next: any) => {
    setS(next);
    saveShopSettings(next);
  };
  const rows = s.originalProducts.filter((item) => item.name.toLowerCase().includes(query.trim().toLowerCase()));
  return (
    <AdminLayout title="Inventory">
      <p className="mb-5 text-sm text-ink/55">
        Manual availability controls. WhatsApp activity never changes inventory.
      </p>
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <Input className="sm:max-w-xs" aria-label="Search artwork inventory" placeholder="Search artworks" value={query} onChange={(event) => setQuery(event.target.value)} />
        <span className="text-xs text-muted-foreground">{rows.length} artworks</span>
      </div>
      <div className="rounded-lg border">
        <Table className="min-w-[600px]">
          <TableHeader><TableRow><TableHead>Artwork</TableHead><TableHead>Status</TableHead><TableHead>Availability actions</TableHead></TableRow></TableHeader>
          <TableBody>
          {!rows.length && <TableRow><TableCell colSpan={3}>No matching artworks.</TableCell></TableRow>}
          {rows.map((x) => <TableRow key={x.id}>
            <TableCell>
            <div className="flex items-center gap-3">
              <AdminThumbnail src={x.imageUrl} />
              <div>
                <strong>{x.name}</strong>
                <p className="text-xs text-ink/45">Original · one of one</p>
              </div>
            </div>
            </TableCell>
            <TableCell><StatusBadge status={x.status} /></TableCell>
            <TableCell>
            <div className="flex flex-wrap gap-2 md:justify-end">
              {["published", "sold_out", "archived"].map((status) => (
                <Button size="sm" variant="outline"
                  key={status}
                  onClick={() =>
                    save({
                      ...s,
                      originalProducts: s.originalProducts.map((p) =>
                        p.id === x.id
                          ? {
                              ...p,
                              status: status as any,
                              available: status === "published",
                              updatedAt: new Date().toISOString(),
                            }
                          : p,
                      ),
                    })
                  }
                  className="capitalize"
                >
                  {status.replace("_", " ")}
                </Button>
              ))}
            </div>
            </TableCell>
          </TableRow>)}
          </TableBody>
        </Table>
      </div>
    </AdminLayout>
  );
}
