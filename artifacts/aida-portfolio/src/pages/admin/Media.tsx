import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useEffect, useRef, useState } from "react";
import { assetImages, portrait } from "@/lib/assets";
import AdminLayout from "@/components/admin/AdminLayout";
export default function Media() {
  const uploadInput = useRef<HTMLInputElement>(null);
  const [source, setSource] = useState("all");
  const [loadError, setLoadError] = useState(false);
  const [uploaded, setUploaded] = useState<string[]>([]);
  const [state, setState] = useState<"idle" | "uploading" | "saved" | "error">(
    "idle",
  );
  const password =
    sessionStorage.getItem("aida-admin-password") ||
    import.meta.env.VITE_ADMIN_PASSWORD ||
    "a0019280718";
  useEffect(() => {
    fetch("/api/admin/product-media", {
      headers: { "x-admin-password": password },
    })
      .then((response) => {
        if (!response.ok) throw new Error("Unable to load uploads");
        return response.json();
      })
      .then((imagePayload) => setUploaded(imagePayload.images || []))
      .catch(() => {
        setLoadError(true);
      });
  }, [password]);
  const images = [...new Set([...(source !== "uploads" ? [portrait, ...assetImages] : []), ...(source !== "assets" ? uploaded : [])])];
  const upload = async (file?: File) => {
    if (!file) return;
    setState("uploading");
    const body = new FormData();
    body.append("image", file);
    body.append("productId", "media-library");
    try {
      const response = await fetch("/api/admin/product-media", {
        method: "POST",
        headers: { "x-admin-password": password },
        body,
      });
      const payload = await response.json();
      if (!response.ok || !payload.imageUrl) throw new Error();
      setUploaded((current) => [...current, payload.imageUrl]);
      setState("saved");
    } catch {
      setState("error");
    }
  };
  return (
    <AdminLayout title="Media Library" actions={
      <Button type="button" disabled={state === "uploading"} onClick={() => uploadInput.current?.click()}>
        {state === "uploading" ? "Uploading…" : "Upload image"}
      </Button>
    }>
      <input ref={uploadInput} type="file" hidden accept="image/jpeg,image/png,image/webp"
        onChange={(event) => { void upload(event.currentTarget.files?.[0]); event.currentTarget.value = ""; }} />
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <Tabs value={source} onValueChange={setSource}><TabsList>
          <TabsTrigger value="all">All images</TabsTrigger>
          <TabsTrigger value="uploads">Uploads</TabsTrigger>
          <TabsTrigger value="assets">Project assets</TabsTrigger>
        </TabsList></Tabs>
        <span className="text-xs text-muted-foreground">{images.length} images</span>
      </div>
      {loadError && <p role="alert" className="mb-3 text-destructive">Saved uploads could not be loaded.</p>}
      {!images.length && <p className="rounded-lg border p-4">No images in this view.</p>}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
        {images.map((src, index) => (
          <figure
            key={`${src}-${index}`}
            className="border border-ink/10 bg-paper p-2"
          >
            <img
              src={src}
              alt={`Studio media ${index + 1}`}
              className="aspect-square w-full rounded object-cover" loading="lazy"
            />
            <figcaption className="mt-2 text-xs text-ink/50">
              <a href={src} target="_blank" rel="noreferrer" className="underline underline-offset-4">Open image {index + 1}</a>
            </figcaption>
          </figure>
        ))}
      </div>
      <p aria-live="polite" className="mt-6 text-sm font-semibold">
        {state === "saved"
          ? "Image uploaded successfully."
          : state === "error"
            ? "Image upload failed. Existing media was preserved."
            : "Uploaded images are stored persistently in the database and are available on every device."}
      </p>
    </AdminLayout>
  );
}
