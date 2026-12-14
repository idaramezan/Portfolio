import { sql } from "drizzle-orm";
import { check, index, pgTable, primaryKey, text, timestamp, uuid } from "drizzle-orm/pg-core";

export const productDrops = pgTable("product_drops", {
  id: uuid("id").primaryKey(),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  releaseAt: timestamp("release_at", { withTimezone: true }).notNull(),
  status: text("status").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  check("product_drops_name_check", sql`length(trim(${table.name})) > 0`),
  check("product_drops_status_check", sql`${table.status} IN ('draft', 'published', 'cancelled')`),
]);

export const productDropProducts = pgTable("product_drop_products", {
  productId: text("product_id").primaryKey(),
  dropId: uuid("drop_id").notNull().references(() => productDrops.id, { onDelete: "restrict" }),
}, (table) => [index("product_drop_products_drop_idx").on(table.dropId)]);

export const productDropInterests = pgTable("product_drop_interests", {
  dropId: uuid("drop_id").notNull().references(() => productDrops.id, { onDelete: "restrict" }),
  email: text("email").notNull(),
  productId: text("product_id").notNull(),
  locale: text("locale").notNull(),
  subscribedAt: timestamp("subscribed_at", { withTimezone: true }).notNull().defaultNow(),
  deliveryStatus: text("delivery_status").notNull().default("pending"),
  deliveredAt: timestamp("delivered_at", { withTimezone: true }),
  claimedAt: timestamp("claimed_at", { withTimezone: true }),
  firstAttemptAt: timestamp("first_attempt_at", { withTimezone: true }),
  deliveryKey: uuid("delivery_key").notNull().defaultRandom(),
}, (table) => [
  primaryKey({ columns: [table.dropId, table.email] }),
  check("product_drop_interests_email_check", sql`${table.email} = lower(trim(${table.email}))`),
  check("product_drop_interests_locale_check", sql`${table.locale} IN ('en', 'tr')`),
  check("product_drop_interests_delivery_status_check", sql`${table.deliveryStatus} IN ('pending', 'sending', 'sent', 'failed', 'ineligible')`),
]);
