import { index, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import { createdAt, id, json } from "./columns.js";

type ItemData = Record<string, unknown>;

/**
 * Items of plugin content types (`type` = `<plugin id>:<name>`): the generic store, so every type gets
 * one draft → publish workflow. `draft` is what people and the AI edit; `published` is the live copy a
 * person made from it (null: never live). The data is checked by the type's own schema on every save.
 */
export const items = sqliteTable(
  "items",
  {
    id: id(),
    type: text("type").notNull(),
    locale: text("locale").notNull(),
    slug: text("slug").notNull(),
    draft: json<ItemData>("draft").notNull(),
    published: json<ItemData>("published"),
    publishedAt: text("published_at"),
    createdBy: text("created_by").notNull(),
    createdAt: createdAt(),
    updatedBy: text("updated_by").notNull(),
    updatedAt: text("updated_at").notNull(),
    /** In the trash since then (ADR 0077). Never set while `published` is. */
    trashedAt: text("trashed_at"),
  },
  (t) => [
    uniqueIndex("items_type_locale_slug").on(t.type, t.locale, t.slug),
    index("items_type_live").on(t.type, t.locale, t.publishedAt),
  ],
);
