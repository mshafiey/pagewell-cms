import { integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { createdAt, flag } from "./columns.js";

// The site preview. JSON columns are plain text on purpose: undo, apply and "go back" move them
// inside the database, so the server never parses the whole site.

/** One part of the website. `data` null means removed in the preview. */
const partColumns = () => ({
  /** `look`, `texts`, `menu:<key>:<locale>`, `page:<id>`, `list:<id>`. */
  key: text("key").notNull(),
  data: text("data"),
  /** A page's ready search rows, made when the page is changed. */
  search: text("search"),
});

/** When the live part last changed before this change began ("" means it was not live). */
const liveAt = () => text("live_at").notNull();

/** What differs from the live site: one row per changed part. `rev` is new with every write. */
export const siteDraft = sqliteTable(
  "site_draft",
  { ...partColumns(), liveAt: liveAt(), rev: text("rev").notNull() },
  (t) => [primaryKey({ columns: [t.key] })],
);

/** What was done in the preview, newest last. Undo and redo move between the two sides of a step. */
export const siteDraftSteps = sqliteTable("site_draft_steps", {
  /** Grows, so the order never depends on a clock. */
  seq: integer("seq").primaryKey({ autoIncrement: true }),
  id: text("id").notNull().unique(),
  label: text("label").notNull(),
  /** What it was done to, for example the page title. */
  subject: text("subject"),
  changes: integer("changes").notNull(),
  keys: text("keys", { mode: "json" }).$type<string[]>().notNull(),
  /** Size of both sides, so the history stays small. */
  bytes: integer("bytes").notNull().default(0),
  undone: flag("undone"),
  createdBy: text("created_by").notNull(),
  viaAi: flag("via_ai"),
  createdAt: createdAt(),
});

/** The parts of a step before and after it. A part that was not in the preview on that side has no row. */
export const siteDraftStepParts = sqliteTable(
  "site_draft_step_parts",
  {
    stepId: text("step_id")
      .notNull()
      .references(() => siteDraftSteps.id, { onDelete: "cascade" }),
    side: text("side", { enum: ["before", "after"] }).notNull(),
    ...partColumns(),
    liveAt: liveAt(),
  },
  (t) => [primaryKey({ columns: [t.stepId, t.side, t.key] })],
);

/** Each apply of the preview; the newest few are kept. */
export const siteApplied = sqliteTable("site_applied", {
  seq: integer("seq").primaryKey({ autoIncrement: true }),
  id: text("id").notNull().unique(),
  createdBy: text("created_by").notNull(),
  createdAt: createdAt(),
});

/** What was live before that apply. `data` null means the part did not exist. */
export const siteAppliedParts = sqliteTable(
  "site_applied_parts",
  {
    appliedId: text("applied_id")
      .notNull()
      .references(() => siteApplied.id, { onDelete: "cascade" }),
    ...partColumns(),
  },
  (t) => [primaryKey({ columns: [t.appliedId, t.key] })],
);
