import {
  type InboxEntry,
  InboxStatusInputSchema,
  type PluginInbox,
  PluginInboxSchema,
} from "@pagewell/schemas";
import { sql } from "drizzle-orm";
import type { Actor } from "../actor.js";
import type { Db } from "../db/db.js";
import { AppError } from "../errors.js";
import { recordAudit } from "../modules/audit/audit.service.js";
import { createPostDraft } from "../modules/posts/posts.drafts.js";
import { requirePermission } from "../permissions/permissions.js";
import { type Collector, fail, pluginDeps } from "./context.js";
import type { FormStore, PluginDeps, PluginPublicForm } from "./contract.js";
import type { InstalledAdminRoute } from "./installed.js";
import { parseOrThrow } from "./parse.js";
import { checkScreenFields } from "./screens.js";
import { offPluginRoute, pluginIsOn } from "./state-check.js";

// Form inboxes (ADR 0049): the entries of a plugin form with a status each, read and changed through
// core routes, so a plugin ships no admin code and no SQL of its own. Never the sender's hash.

/** Most entries one inbox list returns, newest first. */
export const INBOX_ENTRIES_MAX = 100;

/** The table name passed the registry's check (`<prefix>_[a-z0-9_]+`), so it is safe as an identifier. */
const tableOf = (form: FormStore) => sql.identifier(form.table);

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

function needInbox(form: FormStore): NonNullable<FormStore["inbox"]> {
  if (!form.inbox) throw new Error(`Form ${form.name} has no inbox`);
  return form.inbox;
}

/** A form's newest entries with their status, optionally only those with `status`. One query. */
export async function listInboxEntries<I>(
  deps: { db: Db },
  form: FormStore<I>,
  query: { status?: string; limit?: number } = {},
): Promise<(InboxEntry & { data: I })[]> {
  needInbox(form);
  const n = Math.min(Math.max(1, Math.trunc(query.limit ?? INBOX_ENTRIES_MAX)), INBOX_ENTRIES_MAX);
  const where = query.status === undefined ? sql`` : sql`WHERE status = ${query.status}`;
  const rows = await deps.db.all<EntryRow>(
    sql`SELECT ${columns(form)} FROM ${tableOf(form)} ${where} ORDER BY created_at DESC, id DESC LIMIT ${n}`,
  );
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
    sql`UPDATE ${tableOf(form)} SET status = ${status} WHERE id = ${id} RETURNING id`,
  );
  if (done.length === 0) throw new AppError("not_found", "Entry not found");
  await recordAudit(deps, actor, { action: "form_entry.status", targetType: form.table, targetId: id });
  return getInboxEntry(deps, form, id);
}

/** "Make a post draft": one post per entry, then the inbox's `post.status`. */
async function entryToPost<I>(
  deps: PluginDeps,
  actor: Actor,
  form: FormStore<I>,
  def: PluginPublicForm<I>,
  id: string,
) {
  const post = def.inbox?.post;
  if (!post) throw new AppError("not_found", "Not found");
  const entry = await getInboxEntry(deps, form, id);
  if (entry.postId) throw new AppError("conflict", "This entry already has a post draft");
  const draft = await createPostDraft(deps, actor, post.draft(entry.data));
  // Two clicks at once: only the first keeps its post; the second draft stays a harmless draft.
  const kept = await deps.db.all<{ id: string }>(
    sql`UPDATE ${tableOf(form)} SET post_id = ${draft.id} WHERE id = ${id} AND post_id IS NULL RETURNING id`,
  );
  if (kept.length === 0) throw new AppError("conflict", "This entry already has a post draft");
  return setInboxStatus(deps, actor, form, id, post.status);
}

/** True when the plugin's migrations name `column TEXT` (a missing column would fail every entry). */
const hasColumn = (migrations: readonly { sql: string }[], column: string) =>
  migrations.some((m) => new RegExp(String.raw`\b${column}\s+TEXT\b`, "i").test(m.sql));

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
  if (!hasColumn(plugin.migrations, "status"))
    fail(plugin.id, `form ${form.name}: the table needs a status TEXT column`);
  if (def.post) {
    if (!def.statuses.includes(def.post.status))
      fail(plugin.id, `form ${form.name}: post.status is not a status`);
    if (!hasColumn(plugin.migrations, "post_id"))
      fail(plugin.id, `form ${form.name}: the table needs a post_id TEXT column`);
  }
  return parsed.data;
}

type Call = { body: unknown; params: Record<string, string>; deps: PluginDeps; actor: Actor };
type Route = { method: InstalledAdminRoute["method"]; path: string; run(call: Call): Promise<unknown> };

function routesOf<I>(form: FormStore<I>, def: PluginPublicForm<I>): Route[] {
  const base = `/inbox/${form.name}/entries`;
  const id = (c: Call) => c.params.id ?? "";
  const status = (c: Call) => parseOrThrow(InboxStatusInputSchema, c.body, "Invalid input").status;
  const routes: Route[] = [
    { method: "GET", path: base, run: async (c) => ({ items: await listInboxEntries(c.deps, form) }) },
    { method: "GET", path: `${base}/:id`, run: (c) => getInboxEntry(c.deps, form, id(c)) },
    {
      method: "PUT",
      path: `${base}/:id`,
      run: (c) => setInboxStatus(c.deps, c.actor, form, id(c), status(c)),
    },
  ];
  if (def.inbox?.post)
    routes.push({
      method: "POST",
      path: `${base}/:id/post`,
      run: (c) => entryToPost(c.deps, c.actor, form, def, id(c)),
    });
  return routes;
}

/**
 * The inbox routes under `/inbox/<form>/entries`: plugin on, a person (never the AI: entries are
 * visitors' words) with the inbox's permission.
 */
export function inboxRoutes<I>(
  c: Collector,
  form: FormStore<I>,
  def: PluginPublicForm<I>,
): InstalledAdminRoute[] {
  const permission = def.inbox?.permission ?? "";
  return routesOf(form, def).map((route) => {
    c.claim(`admin route ${route.method} ${route.path}`);
    return {
      method: route.method,
      path: route.path,
      permission,
      async run(call) {
        if (!(await pluginIsOn(call.deps, c.plugin.id))) throw offPluginRoute();
        requirePermission(call.actor, permission);
        if (call.actor.type === "ai")
          throw new AppError("forbidden", "You do not have permission to do this");
        return route.run({ ...call, deps: pluginDeps(call.deps) });
      },
    };
  });
}
