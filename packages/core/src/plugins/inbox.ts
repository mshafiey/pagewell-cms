import { type InboxEntry, type InboxListQuery, type PluginInbox, PluginInboxSchema } from "@pagewell/schemas";
import { sql } from "drizzle-orm";
import type { Actor } from "../actor.js";
import type { Db } from "../db/db.js";
import { splitStatements } from "../db/migrate.js";
import { AppError } from "../errors.js";
import { recordAudit } from "../modules/audit/audit.service.js";
import { type Collector, fail } from "./context.js";
import type { FormStore, PluginDeps, PluginPublicForm } from "./contract.js";
import { checkScreenFields } from "./screens.js";

// Form inboxes (ADR 0050): the entries of a plugin form with a status each, read and changed through
// core routes, so a plugin ships no admin code and no SQL of its own. Never the sender's hash.

/** Most entries `listInboxEntries` returns, newest first. */
export const INBOX_ENTRIES_MAX = 100;

/** The table name passed the registry's check (`<prefix>_[a-z0-9_]+`), so it is safe as an identifier. */
export const tableOf = (form: FormStore) => sql.identifier(form.table);

type EntryRow = { id: string; data: string; created_at: string; status: string; post_id: string | null };

const columns = (form: FormStore) =>
  form.inbox?.post
    ? sql`id, data, created_at, status, post_id`
    : sql`id, data, created_at, status, NULL AS post_id`;

function toEntry<I>(form: FormStore<I>, row: EntryRow): (InboxEntry & { data: I }) | null {
  const parsed = form.fields.safeParse(JSON.parse(row.data));
  if (!parsed.success) return null;
  return {
    id: row.id,
    data: parsed.data,
    status: row.status,
    createdAt: row.created_at,
    postId: row.post_id,
  };
}

export function needInbox(form: FormStore): NonNullable<FormStore["inbox"]> {
  if (!form.inbox) throw new Error(`Form ${form.name} has no inbox`);
  return form.inbox;
}

/** Newest first, from after the cursor `<createdAt>|<id>`, optionally only those with `status`. One query. */
function entryRows(db: Db, form: FormStore, query: { status?: string; cursor?: string }, limit: number) {
  const [at, id] = query.cursor?.split("|") ?? [];
  const status = query.status === undefined ? sql`` : sql`AND status = ${query.status}`;
  const after = at && id ? sql`AND (created_at, id) < (${at}, ${id})` : sql``;
  return db.all<EntryRow>(
    sql`SELECT ${columns(form)} FROM ${tableOf(form)} WHERE 1 ${status} ${after} ORDER BY created_at DESC, id DESC LIMIT ${limit}`,
  );
}

/**
 * One page of the inbox screen. The cursor is the last row read, also when an older schema wrote that
 * row and it is left out, so the next page never starts too early or too late.
 */
export async function listInboxPage(deps: { db: Db }, form: FormStore, query: InboxListQuery) {
  const rows = await entryRows(deps.db, form, query, query.limit + 1);
  const page = rows.slice(0, query.limit);
  const last = page.at(-1);
  return {
    items: page.flatMap((r) => toEntry(form, r) ?? []),
    nextCursor: rows.length > query.limit && last ? `${last.created_at}|${last.id}` : null,
  };
}

/** A form's newest entries with their status, optionally only those with `status`. One query. */
export async function listInboxEntries<I>(
  deps: { db: Db },
  form: FormStore<I>,
  query: { status?: string; limit?: number } = {},
): Promise<(InboxEntry & { data: I })[]> {
  needInbox(form);
  const n = Math.min(Math.max(1, Math.trunc(query.limit ?? INBOX_ENTRIES_MAX)), INBOX_ENTRIES_MAX);
  const rows = await entryRows(deps.db, form, query, n);
  return rows.flatMap((r) => toEntry(form, r) ?? []);
}

/** One entry, or a 404 (also for a row an older schema wrote that no longer fits). */
export async function getInboxEntry<I>(deps: { db: Db }, form: FormStore<I>, id: string) {
  needInbox(form);
  const [row] = await deps.db.all<EntryRow>(
    sql`SELECT ${columns(form)} FROM ${tableOf(form)} WHERE id = ${id}`,
  );
  const entry = row && toEntry(form, row);
  if (!entry) throw new AppError("not_found", "Entry not found");
  return entry;
}

/**
 * The columns a new status writes. `status_at` (ADR 0065) moves only on a real change, so setting the
 * same status again does not keep an entry longer.
 */
export const statusColumns = (deps: PluginDeps, form: FormStore, status: string) =>
  needInbox(form).statusAt
    ? sql`status_at = CASE WHEN status = ${status} THEN status_at ELSE ${deps.clock.now()} END, status = ${status}`
    : sql`status = ${status}`;

/** Sets an entry's status (one of the inbox's), audited when a person or the AI does it. */
export async function setInboxStatus<I>(
  deps: PluginDeps,
  actor: Actor | null,
  form: FormStore<I>,
  id: string,
  status: string,
) {
  if (!needInbox(form).statuses.includes(status))
    throw new AppError("validation", "Invalid input", { status: ["Not a status of this inbox"] });
  const done = await deps.db.all<{ id: string }>(
    sql`UPDATE ${tableOf(form)} SET ${statusColumns(deps, form, status)} WHERE id = ${id} RETURNING id`,
  );
  if (done.length === 0) throw new AppError("not_found", "Entry not found");
  await recordAudit(deps, actor, { action: "form_entry.status", targetType: form.table, targetId: id });
  return getInboxEntry(deps, form, id);
}

/**
 * True when one statement of the plugin's migrations names both `table` and `column TEXT` (a missing
 * column would fail every entry).
 */
export const hasColumn = (migrations: readonly { sql: string }[], table: string, column: string) =>
  migrations
    .flatMap((m) => splitStatements(m.sql))
    .some((s) => [table, String.raw`${column}\s+TEXT`].every((p) => new RegExp(`\\b${p}\\b`, "i").test(s)));

/** At start: the inbox is valid, its table has the columns it needs, and its post status is one of its own. */
export function checkInbox<I>(c: Collector, form: PluginPublicForm<I>): PluginInbox | undefined {
  const { plugin } = c;
  const def = form.inbox;
  if (!def) return undefined;
  const { label, statuses, fields } = def;
  const parsed = PluginInboxSchema.safeParse({
    name: form.name,
    label,
    statuses,
    fields,
    post: Boolean(def.post),
  });
  if (!parsed.success) fail(plugin.id, `form ${form.name}: invalid inbox`);
  if (new Set(def.statuses).size !== def.statuses.length)
    fail(plugin.id, `form ${form.name}: a status is repeated`);
  checkScreenFields(plugin.id, `inbox ${form.name}`, parsed.data.fields);
  c.known(def.permission);
  if (!hasColumn(plugin.migrations, form.table, "status"))
    fail(plugin.id, `form ${form.name}: the table needs a status TEXT column`);
  if (def.post) {
    if (!def.statuses.includes(def.post.status))
      fail(plugin.id, `form ${form.name}: post.status is not a status`);
    if (!hasColumn(plugin.migrations, form.table, "post_id"))
      fail(plugin.id, `form ${form.name}: the table needs a post_id TEXT column`);
  }
  return parsed.data;
}
