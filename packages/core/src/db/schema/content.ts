import type { BlockEnvelope, ContentStatus, ReviewNote, RichTextDoc } from "@pagewell/schemas";
import { sql } from "drizzle-orm";
import { index, primaryKey, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import { createdAt, flag, id, json } from "./columns.js";
import { media } from "./media.js";
import { categories, tags } from "./taxonomy.js";
import { users } from "./users.js";

const STATUS = ["draft", "in_review", "scheduled", "published"] as const satisfies readonly ContentStatus[];

/** Kinds of content: `post` and `page` are built in, plugins add more. */
export const contentTypes = sqliteTable("content_types", {
  id: text("id").primaryKey(),
  label: text("label").notNull(),
  builtin: flag("builtin"),
  createdAt: createdAt(),
});

// Users are disabled, never deleted, so author foreign keys have no ON DELETE.
// Columns shared by posts and pages. One composite index per list, for keyset paging.
const entryColumns = () => ({
  id: id(),
  status: text("status", { enum: STATUS }).notNull().default("draft"),
  authorId: text("author_id")
    .notNull()
    .references(() => users.id),
  publishAt: text("publish_at"),
  publishedAt: text("published_at"),
  createdAt: createdAt(),
  updatedAt: text("updated_at").notNull(),
  trashedAt: text("trashed_at"),
  /** The last review message (sent for review or sent back), or null. */
  reviewNote: json<ReviewNote>("review_note"),
});

export const posts = sqliteTable(
  "posts",
  {
    ...entryColumns(),
    type: text("type")
      .notNull()
      .default("post")
      .references(() => contentTypes.id),
    categoryId: text("category_id").references(() => categories.id, { onDelete: "set null" }),
    coverMediaId: text("cover_media_id").references(() => media.id, { onDelete: "set null" }),
    featured: flag("featured"),
  },
  (t) => [
    index("posts_list").on(t.type, t.status, t.publishedAt, t.id),
    index("posts_admin_list").on(t.type, t.updatedAt, t.id),
    index("posts_category").on(t.categoryId, t.status, t.publishedAt, t.id),
    index("posts_author").on(t.authorId, t.updatedAt, t.id),
    index("posts_schedule").on(t.status, t.publishAt),
    // Few posts are featured: a partial index, so a page never reads the others to find them.
    // It leads with `featured`, else SQLite may take `posts_list`, which fits the other conditions as well.
    index("posts_featured")
      .on(t.featured, t.type, t.status, t.publishedAt, t.id)
      .where(sql`${t.featured} = 1`),
  ],
);

export const postTranslations = sqliteTable(
  "post_translations",
  {
    postId: text("post_id")
      .notNull()
      .references(() => posts.id, { onDelete: "cascade" }),
    locale: text("locale").notNull(),
    title: text("title").notNull(),
    slug: text("slug").notNull(),
    summary: text("summary"),
    body: json<RichTextDoc>("body").notNull(),
    seoTitle: text("seo_title"),
    seoDescription: text("seo_description"),
  },
  (t) => [
    primaryKey({ columns: [t.postId, t.locale] }),
    uniqueIndex("post_translations_slug").on(t.locale, t.slug),
  ],
);

export const postTags = sqliteTable(
  "post_tags",
  {
    postId: text("post_id")
      .notNull()
      .references(() => posts.id, { onDelete: "cascade" }),
    tagId: text("tag_id")
      .notNull()
      .references(() => tags.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.postId, t.tagId] }), index("post_tags_tag").on(t.tagId)],
);

export const pages = sqliteTable("pages", { ...entryColumns(), isHome: flag("is_home") }, (t) => [
  // At most one home page: a partial unique index, so a race cannot create two.
  uniqueIndex("pages_home").on(t.isHome).where(sql`${t.isHome} = 1`),
  index("pages_list").on(t.status, t.publishedAt, t.id),
  index("pages_admin_list").on(t.updatedAt, t.id),
  index("pages_schedule").on(t.status, t.publishAt),
]);

export const pageTranslations = sqliteTable(
  "page_translations",
  {
    pageId: text("page_id")
      .notNull()
      .references(() => pages.id, { onDelete: "cascade" }),
    locale: text("locale").notNull(),
    title: text("title").notNull(),
    slug: text("slug").notNull(),
    blocks: json<BlockEnvelope[]>("blocks").notNull(),
    seoTitle: text("seo_title"),
    seoDescription: text("seo_description"),
  },
  (t) => [
    primaryKey({ columns: [t.pageId, t.locale] }),
    uniqueIndex("page_translations_slug").on(t.locale, t.slug),
  ],
);

/** A full snapshot of a post, page or plugin item before each save. */
export const revisions = sqliteTable(
  "revisions",
  {
    id: id(),
    entityType: text("entity_type", { enum: ["post", "page", "item"] }).notNull(),
    entityId: text("entity_id").notNull(),
    snapshot: json<unknown>("snapshot").notNull(),
    authorId: text("author_id").references(() => users.id),
    viaAi: flag("via_ai"),
    createdAt: createdAt(),
  },
  (t) => [index("revisions_entity").on(t.entityType, t.entityId, t.createdAt, t.id)],
);
