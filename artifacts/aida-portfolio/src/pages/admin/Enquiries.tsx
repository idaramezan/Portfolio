import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useEffect, useState } from "react";
import AdminLayout from "@/components/admin/AdminLayout";
import { ADMIN_PASSWORD_SESSION_KEY } from "@/pages/Admin";
type Enquiry = {
  id: string;
  enquiry_number: string;
  enquiry_type: string;
  subject_name: string;
  customer_name: string;
  customer_email: string;
  country?: string;
  city?: string;
  phone?: string;
  organisation?: string;
  project_type?: string;
  desired_duration?: string;
  deadline?: string;
  budget_range?: string;
  reference_links?: string;
  message?: string;
  status: string;
  admin_note?: string;
  submitted_at: string;
};
export default function Enquiries() {
  const [selectedId, setSelectedId] = useState<string>();
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [items, setItems] = useState<Enquiry[]>([]);
  const load = () =>
    fetch("/api/admin/enquiries", {
      headers: {
        "x-admin-password":
          sessionStorage.getItem(ADMIN_PASSWORD_SESSION_KEY) || "",
      },
    })
      .then((response) => {
        if (!response.ok) throw new Error(`Could not load enquiries (HTTP ${response.status}).`);
        return response.json();
      })
      .then((x) => setItems(x.enquiries || []));
  useEffect(() => {
    void load().catch((reason: Error) => setError(reason.message));
  }, []);
  const update = async (item: Enquiry, changes: Partial<Enquiry>) => {
    setError("");
    try {
    const response = await fetch(`/api/admin/enquiries/${item.id}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        "x-admin-password":
          sessionStorage.getItem(ADMIN_PASSWORD_SESSION_KEY) || "",
      },
      body: JSON.stringify({
        status: changes.status || item.status,
        adminNote: changes.admin_note ?? item.admin_note,
      }),
    });
    if (!response.ok) throw new Error(`Could not save enquiry (HTTP ${response.status}).`);
    await load();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not save enquiry."); }
  };
  const visible = items.filter((item) => [item.subject_name, item.enquiry_number, item.customer_name, item.customer_email].some((value) => value?.toLowerCase().includes(query.trim().toLowerCase())));
  return (
    <AdminLayout title="Creative Enquiries">
      <div className="mb-4 flex flex-wrap gap-3">
        <Input className="sm:max-w-sm" aria-label="Search enquiries" placeholder="Search enquiries" value={query} onChange={(event) => setQuery(event.target.value)} />
      </div>
      {error && <p role="alert" className="mb-3 text-destructive">{error}</p>}
      <div className="mb-4 rounded-lg border">
        <Table className="min-w-[620px]">
          <TableHeader><TableRow><TableHead>Enquiry</TableHead><TableHead>Customer</TableHead><TableHead>Status</TableHead><TableHead>Received</TableHead><TableHead><span className="sr-only">Actions</span></TableHead></TableRow></TableHeader>
          <TableBody>
            {!visible.length && <TableRow><TableCell colSpan={5}>No matching enquiries.</TableCell></TableRow>}
            {visible.map((item) => <TableRow key={item.id} data-state={item.id === selectedId ? "selected" : undefined}>
              <TableCell><strong>{item.subject_name}</strong><p className="text-xs text-muted-foreground">{item.enquiry_number}</p></TableCell>
              <TableCell>{item.customer_name}</TableCell>
              <TableCell>{item.status.replaceAll("_", " ")}</TableCell>
              <TableCell>{new Date(item.submitted_at).toLocaleDateString()}</TableCell>
              <TableCell><Button size="sm" variant="outline" aria-expanded={item.id === selectedId} onClick={() => setSelectedId(item.id === selectedId ? undefined : item.id)}>{item.id === selectedId ? "Close" : "Open"}</Button></TableCell>
            </TableRow>)}
          </TableBody>
        </Table>
      </div>
      <div className="grid gap-4">
        {visible.filter((item) => item.id === selectedId).map((item) => (
            <article className="admin-card" key={item.id}>
              <div className="flex flex-wrap justify-between gap-3">
                <div>
                  <p className="text-xs font-bold text-coral">
                    {item.enquiry_number} ·{" "}
                    {item.enquiry_type.replace("_", " ").toUpperCase()}
                  </p>
                  <h2 className="mt-1 font-serif text-2xl">
                    {item.subject_name}
                  </h2>
                  <p>
                    {item.customer_name} ·{" "}
                    <a href={`mailto:${item.customer_email}`}>
                      {item.customer_email}
                    </a>
                  </p>
                  <p className="text-sm text-ink/60">
                    {item.country} {item.city} {item.organisation}
                  </p>
                </div>
                <select
                  className="h-11 border bg-paper px-3"
                  value={item.status}
                  onChange={(e) =>
                    void update(item, { status: e.target.value })
                  }
                >
                  <option>new</option>
                  <option>replied</option>
                  <option>in_discussion</option>
                  <option>booked</option>
                  <option>closed</option>
                </select>
              </div>
              {item.message && (
                <p className="mt-4 whitespace-pre-wrap border-t pt-4">
                  {item.message}
                </p>
              )}
              {item.enquiry_type === "moving_image" && (
                <dl className="mt-4 grid gap-2 border-t pt-4 text-sm sm:grid-cols-2">
                  <div><dt className="font-bold">Project type</dt><dd>{item.project_type || "—"}</dd></div>
                  <div><dt className="font-bold">Budget</dt><dd>{item.budget_range || "—"}</dd></div>
                  <div><dt className="font-bold">Duration</dt><dd>{item.desired_duration || "—"}</dd></div>
                  <div><dt className="font-bold">Deadline</dt><dd>{item.deadline || "—"}</dd></div>
                  {item.reference_links && <div className="sm:col-span-2"><dt className="font-bold">Reference</dt><dd><a href={item.reference_links} target="_blank" rel="noreferrer">{item.reference_links}</a></dd></div>}
                </dl>
              )}
              <Textarea
                className="mt-4 w-full border bg-paper p-3"
                aria-label="Private admin note"
                placeholder="Private admin note"
                defaultValue={item.admin_note || ""}
                onBlur={(e) =>
                  void update(item, { admin_note: e.target.value })
                }
              />
              <small>{new Date(item.submitted_at).toLocaleString()}</small>
            </article>
        ))}
      </div>
    </AdminLayout>
  );
}
