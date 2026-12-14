import { createHash } from "node:crypto";
import { pool } from "@workspace/db";
import sharp from "sharp";
import { ensureProductImagesTable } from "../routes/product-media";

type Image = { url: string };
type Product = { id: string; primaryImage?: Image; images: Image[]; variants: { id: string; images?: Image[] }[] };
type Slot = { key: string; image: Image };
const assetUrl = (id: string) => `/api/product-images/${id}`;
const maxBytes = 10 * 1024 * 1024;

function slots(products: Product[]): Slot[] {
  return products.flatMap((product) => [
    ...product.images.map((image, index) => ({ key: JSON.stringify([product.id, null, index]), image })),
    ...product.variants.flatMap((variant) => (variant.images || []).map((image, index) => ({
      key: JSON.stringify([product.id, variant.id, index]), image,
    }))),
  ]);
}

let ready: Promise<unknown> | undefined;
function ensureMappings() {
  return ready ??= pool.query(`CREATE TABLE IF NOT EXISTS fourthwall_image_mappings (
    slot TEXT PRIMARY KEY, source_url TEXT NOT NULL, image_id TEXT NOT NULL,
    synced_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`).catch((error) => { ready = undefined; throw error; });
}

async function download(source: string) {
  const url = new URL(source);
  if (url.origin !== "https://imgproxy.fourthwall.dev" || url.username || url.password)
    throw new Error("Unsupported Fourthwall image origin");
  for (let attempt = 0; ; attempt++) {
    try {
      const response = await fetch(url, { redirect: "error", signal: AbortSignal.timeout(10000) });
      if (!response.ok || !response.body) {
        await response.body?.cancel();
        if (response.status === 429) throw new Error("Fourthwall image rate limit");
        throw new Error(`Fourthwall image HTTP ${response.status}`);
      }
      const chunks: Uint8Array[] = [];
      let bytes = 0;
      for await (const chunk of response.body as unknown as AsyncIterable<Uint8Array>) {
        bytes += chunk.length;
        if (bytes > maxBytes) throw new Error("Fourthwall image exceeds size limit");
        chunks.push(chunk);
      }
      const data = Buffer.concat(chunks);
      const image = sharp(data, { limitInputPixels: 32_000_000 });
      const { format } = await image.metadata();
      if (!format || !["jpeg", "png", "webp", "gif", "avif"].includes(format))
        throw new Error("Unsupported Fourthwall image format");
      await image.stats(); // Decode the image before making it available.
      return { data, format };
    } catch (error) {
      if (attempt || !(error instanceof Error) || /HTTP 4|rate limit|size limit|Unsupported/.test(error.message)) throw error;
      await new Promise((resolve) => setTimeout(resolve, 750));
    }
  }
}

export async function storedFourthwallImages(urls: string[]) {
  if (!urls.length) return new Map<string, string>();
  // Until the first sync there is no mapping table and native uploads keep working.
  const schema = await pool.query("SELECT to_regclass('fourthwall_image_mappings') AS name");
  if (!schema.rows[0]?.name) return new Map<string, string>();
  const { rows } = await pool.query(
    "SELECT DISTINCT ON (source_url) source_url, image_id FROM fourthwall_image_mappings WHERE source_url = ANY($1::text[]) ORDER BY source_url, synced_at DESC",
    [urls],
  );
  return new Map<string, string>(rows.map((row) => [row.source_url, assetUrl(row.image_id)]));
}

export async function resolveFourthwallImages(products: Product[]) {
  const entries = slots(products);
  if (!entries.length) return;
  const stored = await storedFourthwallImages([...new Set(entries.map(({ image }) => image.url))]);
  const schema = await pool.query("SELECT to_regclass('fourthwall_image_mappings') AS name");
  if (!schema.rows[0]?.name) return;
  const { rows } = await pool.query("SELECT slot, image_id FROM fourthwall_image_mappings WHERE slot = ANY($1::text[])", [entries.map(({ key }) => key)]);
  const previous = new Map<string, string>(rows.map((row) => [row.slot, assetUrl(row.image_id)]));
  for (const { key, image } of entries) image.url = stored.get(image.url) ?? previous.get(key) ?? image.url;
}

export async function syncFourthwallImages(products: Product[]) {
  await ensureProductImagesTable();
  await ensureMappings();
  const entries = slots(products);
  const { rows } = await pool.query("SELECT slot, source_url, image_id FROM fourthwall_image_mappings");
  const old = new Map(rows.map((row) => [row.slot, row]));
  const bySource = new Map<string, Promise<string>>(rows.map((row) => [row.source_url, Promise.resolve(row.image_id)]));
  const stats = { products: products.length, stored: 0, downloaded: 0, updated: 0, failed: 0 };
  let next = 0;
  await Promise.all(Array.from({ length: 3 }, async () => {
    while (next < entries.length) {
      const { key, image } = entries[next++]!;
      const previous = old.get(key);
      if (previous?.source_url === image.url) { stats.stored++; continue; }
      try {
        let job = bySource.get(image.url);
        const reused = Boolean(job);
        if (!job) {
          job = download(image.url).then(async ({ data, format }) => {
            const id = createHash("sha256").update(data).digest("hex");
            await pool.query(`INSERT INTO product_images (id,original_name,mime_type,byte_size,data)
              VALUES ($1,$2,$3,$4,$5) ON CONFLICT (id) DO NOTHING`,
              [id, `fourthwall.${format}`, `image/${format}`, data.length, data]);
            return id;
          });
          bySource.set(image.url, job);
        }
        const id = await job;
        await pool.query(`INSERT INTO fourthwall_image_mappings (slot,source_url,image_id)
          VALUES ($1,$2,$3) ON CONFLICT (slot) DO UPDATE
          SET source_url=EXCLUDED.source_url,image_id=EXCLUDED.image_id,synced_at=NOW()`, [key, image.url, id]);
        if (previous) stats.updated++;
        else if (reused) stats.stored++;
        else stats.downloaded++;
      } catch {
        stats.failed++;
      }
    }
  }));
  return stats;
}
