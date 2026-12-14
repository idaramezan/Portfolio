import { readFile } from "node:fs/promises";
import pg from "pg";

if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required");
const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
const migration = await readFile(
  new URL("../migrations/0021_product_drops.sql", import.meta.url),
  "utf8",
);
await client.connect();
try {
  await client.query("BEGIN");
  await client.query("SET LOCAL lock_timeout = '5s'");
  await client.query(migration);
  await client.query(await readFile(
    new URL("../migrations/0022_product_drop_registrations.sql", import.meta.url),
    "utf8",
  ));
  await client.query("COMMIT");
  console.log("Product Drops additive migration applied.");
} catch (error) {
  await client.query("ROLLBACK");
  throw error;
} finally {
  await client.end();
}
