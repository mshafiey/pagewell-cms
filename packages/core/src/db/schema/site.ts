import type { List, MenuItem, ThemeFiles } from "@pagewell/schemas";
import { sql } from "drizzle-orm";
import { check, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import { createdAt, id, json } from "./columns.js";

/** One row per top-level settings key (`siteName`, `theme`, …). Values checked by `SettingsSchema`. */
export const settings = sqliteTable("settings", {
  key: text("key").primaryKey(),
  value: json<unknown>("value").notNull(),
  updatedAt: text("updated_at").notNull(),
  updatedBy: text("updated_by"),
});

/**
 * One row (id = 1). Page cache keys include `version`: every change visitors can see runs
 * `UPDATE … SET version = version + 1`, so old cached pages are never read again.
 */
export const siteVersion = sqliteTable(
  "site_version",
  {
    id: integer("id").primaryKey(),
    version: integer("version").notNull().default(1),
    bumpedAt: text("bumped_at"),
  },
  (t) => [check("site_version_single_row", sql`${t.id} = 1`)],
);

export const menus = sqliteTable(
  "menus",
  {
    id: id(),
    /** Theme place, for example `main` or `footer`. */
    key: text("key").notNull(),
    locale: text("locale").notNull(),
    items: json<MenuItem[]>("items").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (t) => [uniqueIndex("menus_key_locale").on(t.key, t.locale)],
);

export const redirects = sqliteTable("redirects", {
  id: id(),
  fromPath: text("from_path").notNull().unique(),
  toPath: text("to_path").notNull(),
  status: integer("status").$type<301 | 302>().notNull().default(301),
  createdAt: createdAt(),
});

/** Lists of the website. Written only when the preview is applied; `data` is the whole `ListSchema`. */
export const lists = sqliteTable("lists", {
  id: id(),
  data: json<List>("data").notNull(),
  updatedAt: text("updated_at").notNull(),
});

/** The live theme: one row, `id = 'live'`. Written only when the preview is applied (`ThemeFilesSchema`). */
export const themes = sqliteTable("themes", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  files: json<ThemeFiles>("files").notNull(),
  updatedAt: text("updated_at").notNull(),
});
