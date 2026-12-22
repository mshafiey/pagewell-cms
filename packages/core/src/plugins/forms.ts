import { hasMarkup, PluginFormSubmitSchema } from "@pagewell/schemas";
import { sql } from "drizzle-orm";
import type { Db } from "../db/db.js";
import { AppError, type FieldErrors } from "../errors.js";
import { FORM_LIMIT_PER_HOUR, senderHash } from "../modules/forms/forms.service.js";
import { loadStoredSettings } from "../modules/settings/settings.load.js";
import type { Storage } from "../ports/storage.js";
import type { Collector } from "./context.js";
import { fail, pluginPrefix } from "./context.js";
import type { FormStore, PluginContext, PluginPublicForm } from "./contract.js";
import {
  checkFormPhotos,
  checkPhotos,
  deletePhotos,
  type FormPhotos,
  photoFolder,
  photoNames,
  readPhoto,
  storePhotos,
} from "./form-photos.js";
import { checkInbox, hasColumn, needInbox } from "./inbox.js";
import { inboxRoutes } from "./inbox-routes.js";
import type { InstalledPublicForm } from "./installed.js";
import { parseOrThrow } from "./parse.js";
import { pluginSettingsIn } from "./settings.js";
import { isPluginOn } from "./state.js";
import { offPluginRoute } from "./state-check.js";

/** The largest body a plugin form may take: the same order as the core contact form. */
export const PLUGIN_FORM_MAX_BYTES = 16 * 1024;
const DEFAULT_MAX_BYTES = 4 * 1024;
const FORM_NAME = /^[a-z][a-z0-9-]{0,30}$/;

/** The table name passed the registry's check (`<prefix>_[a-z0-9_]+`), so it is safe as an identifier. */
const tableOf = (table: string) => sql.identifier(table);

async function countSince(db: Db, table: string, ipHash: string, since: string): Promise<number> {
  const [row] = await db.all<{ n: number }>(
    sql`SELECT count(*) AS n FROM ${tableOf(table)} WHERE ip_hash = ${ipHash} AND created_at >= ${since}`,
  );
  return Number(row?.n ?? 0);
}

type Row = { id: string; data: string; ipHash: string; createdAt: string };
/** With an inbox, a new entry gets its first status; with photos, the row keeps their names (`photos`, JSON). */
const insertRow = (
  db: Db,
  table: string,
  row: Row,
  extra: { status?: string; photos?: readonly string[] },
) => {
  const cols = [sql`id`, sql`data`, sql`ip_hash`, sql`created_at`];
  const vals = [sql`${row.id}`, sql`${row.data}`, sql`${row.ipHash}`, sql`${row.createdAt}`];
  if (extra.status !== undefined) cols.push(sql`status`), vals.push(sql`${extra.status}`);
  if (extra.photos !== undefined) cols.push(sql`photos`), vals.push(sql`${JSON.stringify(extra.photos)}`);
  return db.run(
    sql`INSERT INTO ${tableOf(table)} (${sql.join(cols, sql`, `)}) VALUES (${sql.join(vals, sql`, `)})`,
  );
};

/** Each string (at any depth) that holds markup, by its field path. */
function markupFields(value: unknown, path: string, out: FieldErrors): FieldErrors {
  if (typeof value === "string") {
    if (hasMarkup(value)) out[path || "_"] = ["Plain text only, no HTML"];
  } else if (value && typeof value === "object") {
    for (const [key, item] of Object.entries(value)) markupFields(item, path ? `${path}.${key}` : key, out);
  }
  return out;
}

/** Raw HTML is never stored, even when a plugin's schema forgets to refuse it. */
function refuseMarkup(fields: unknown) {
  const found = markupFields(fields, "", {});
  if (Object.keys(found).length > 0) throw new AppError("validation", "Invalid input", found);
}

/** Most entries `listFormEntries` returns at once. */
export const FORM_ENTRIES_MAX = 100;

/** An entry as plugin code reads it; `photos` (their names) only for a form with photos. */
export type FormEntry<I> = { id: string; data: I; createdAt: string; photos?: string[] };

type EntryRow = { id: string; data: string; created_at: string; photos?: string | null };

/**
 * A form's newest entries, for the plugin's admin routes and MCP tools. Each row is parsed again with
 * the form's schema; a row an older schema wrote that no longer fits is left out. One query.
 */
export async function listFormEntries<I>(
  deps: { db: Db },
  form: FormStore<I>,
  limit = FORM_ENTRIES_MAX,
): Promise<FormEntry<I>[]> {
  const n = Math.min(Math.max(1, Math.trunc(limit)), FORM_ENTRIES_MAX);
  const cols = form.photos ? sql`id, data, created_at, photos` : sql`id, data, created_at`;
  const rows = await deps.db.all<EntryRow>(
    sql`SELECT ${cols} FROM ${tableOf(form.table)} ORDER BY created_at DESC, id DESC LIMIT ${n}`,
  );
  return rows.flatMap((row) => {
    const parsed = form.fields.safeParse(JSON.parse(row.data));
    if (!parsed.success) return [];
    const photos = form.photos ? { photos: photoNames(row.photos) } : {};
    return [{ id: row.id, data: parsed.data, createdAt: row.created_at, ...photos }];
  });
}

const DAY_MS = 86_400_000;

/**
 * Which entries a purge takes: all from before `before`, or with `status` only those that have had that
 * status since then. An entry that got its status before the table kept the time counts from its arrival.
 */
function purgedRows(form: FormStore, before: string, status: string | undefined) {
  if (status === undefined) return sql`created_at < ${before}`;
  const { statuses, statusAt } = needInbox(form);
  if (!statuses.includes(status)) throw new Error(`Form ${form.name} has no status ${status}`);
  if (!statusAt) throw new Error(`Form ${form.name}: a purge by status needs a status_at TEXT column`);
  return sql`status = ${status} AND coalesce(status_at, created_at) < ${before}`;
}

/**
 * Removes a form's entries older than `days` (at least 1), for a plugin's weekly job (ADR 0033). With
 * `only.status`, removes only entries that have had this inbox status for `days` (ADR 0065). Also removes
 * their photos (ADR 0051; pass the job's deps, which hold `storage`). Returns how many went. One query,
 * two with photos: photos go first, so when storage fails the rows stay and the next run tries again.
 */
export async function purgeFormEntries(
  deps: { db: Db; clock: { now(): string }; storage?: Storage },
  form: FormStore,
  days: number,
  only: { status?: string } = {},
): Promise<number> {
  const before = new Date(
    Date.parse(deps.clock.now()) - Math.max(1, Math.trunc(days)) * DAY_MS,
  ).toISOString();
  let purged = purgedRows(form, before, only.status);
  if (form.photos && !deps.storage) throw new Error(`Form ${form.name} has photos: purge it with storage`);
  if (deps.storage && form.photos) {
    const old = await deps.db.all<{ id: string; photos: string | null }>(
      sql`SELECT id, photos FROM ${tableOf(form.table)} WHERE ${purged}`,
    );
    await deletePhotos(
      deps.storage,
      form.photos.folder,
      old.flatMap((r) => photoNames(r.photos)),
    );
    // Exactly these rows: one that a person opens again meanwhile must not stay without its photos.
    purged = sql`id IN (SELECT value FROM json_each(${JSON.stringify(old.map((r) => r.id))}))`;
  }
  const gone = await deps.db.all<{ id: string }>(
    sql`DELETE FROM ${tableOf(form.table)} WHERE ${purged} RETURNING id`,
  );
  return gone.length;
}

/** True when one of the plugin's migrations creates `table` (a typo would fail every visitor). */
const created = (migrations: readonly { sql: string }[], table: string) => {
  const pattern = new RegExp(String.raw`\bCREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?["\x60]?${table}\b`, "i");
  return migrations.some((m) => pattern.test(m.sql));
};

function checkForm(c: Collector, name: string, table: string, maxBytes: number) {
  const { plugin } = c;
  if (!FORM_NAME.test(name)) fail(plugin.id, `invalid form name: ${name}`);
  if (!Number.isInteger(maxBytes) || maxBytes < 256 || maxBytes > PLUGIN_FORM_MAX_BYTES) {
    fail(plugin.id, `form ${name}: maxBytes must be 256 to ${PLUGIN_FORM_MAX_BYTES}`);
  }
  const own = new RegExp(`^${pluginPrefix(plugin.id)}_[a-z0-9_]{1,40}$`);
  if (!own.test(table) || !created(plugin.migrations, table)) {
    fail(plugin.id, `form ${name}: table must be a ${pluginPrefix(plugin.id)}_* table its migrations create`);
  }
  c.claim(`form ${name}`);
}

/** At start: `perHour` is a whole number from 1 to the core limit. */
function checkPerHour(id: string, name: string, perHour: number) {
  if (!Number.isInteger(perHour) || perHour < 1 || perHour > FORM_LIMIT_PER_HOUR) {
    fail(id, `form ${name}: perHour must be 1 to ${FORM_LIMIT_PER_HOUR}`);
  }
}

/**
 * The form's switch: true when it has none, else the named boolean of the plugin's settings. Checked at
 * start, so a typo in the field name fails the start instead of closing the form for good.
 */
function formSwitch(c: Collector, form: PluginPublicForm<unknown>): (pluginSettings: unknown) => boolean {
  const { id, settings } = c.plugin;
  const key = form.enabledBy;
  if (key === undefined) return () => true;
  const defaults = settings?.safeParse({});
  const value = defaults?.success ? (defaults.data as Record<string, unknown>)[key] : undefined;
  if (typeof value !== "boolean") {
    fail(id, `form ${form.name}: enabledBy must name a boolean field of the plugin's settings`);
  }
  return (pluginSettings) => (pluginSettings as Record<string, unknown> | null)?.[key] === true;
}

type Store = { photos?: FormPhotos; status?: string; perHour: number; isOpen: (own: unknown) => boolean };

/** One entry from a visitor; see `forms` for the order of the checks. */
async function submitEntry<I>(
  c: Collector,
  form: PluginPublicForm<I>,
  store: Store,
  call: Parameters<InstalledPublicForm["submit"]>[0],
): Promise<void> {
  const { plugin } = c;
  const { deps, storage, human } = call;
  const { settings } = await loadStoredSettings(deps);
  const own = plugin.settings ? pluginSettingsIn(settings, plugin.id, plugin.settings) : undefined;
  if (!isPluginOn(settings.plugins, plugin.id) || !store.isOpen(own)) throw offPluginRoute();
  const body = await call.readBody();
  const envelope = parseOrThrow(PluginFormSubmitSchema, body.json, "Invalid input");
  const fields = parseOrThrow(form.fields, envelope.fields, "Invalid input");
  refuseMarkup(fields);
  const photos = checkPhotos(body.files, store.photos);
  const sender = await human(envelope.captchaToken);
  // A filled trap looks like success but stores nothing, so a bot learns nothing.
  if (envelope.website) return;
  const now = deps.clock.now();
  const count = (ipHash: string, since: string) => countSince(deps.db, form.table, ipHash, since);
  const ipHash = await senderHash(deps, sender, now, count, store.perHour);
  const row = { id: deps.ids.newId(), data: JSON.stringify(fields), ipHash, createdAt: now };
  const status = store.status;
  if (!store.photos) return void (await insertRow(deps.db, form.table, row, { status }));
  const folder = photoFolder(plugin.id, form.name);
  const names = await storePhotos(storage, folder, row.id, photos);
  try {
    await insertRow(deps.db, form.table, row, { status, photos: names });
  } catch (e) {
    await deletePhotos(storage, folder, names);
    throw e;
  }
}

/**
 * `forms.public`: a visitor form that reuses the core form path. Order: plugin on and form switched on
 * (one settings query), body shape, the plugin's fields, no markup, the photos (count, size, type),
 * Origin and captcha, the trap field, the form's hourly limit (one entry counts once, photos or not),
 * then the photos in the plugin's storage and one row in its table.
 */
export function forms(c: Collector): PluginContext["forms"] {
  const { plugin } = c;
  return {
    public<I>(form: PluginPublicForm<I>): FormStore<I> {
      const maxBytes = form.maxBytes ?? DEFAULT_MAX_BYTES;
      const perHour = form.perHour ?? FORM_LIMIT_PER_HOUR;
      checkForm(c, form.name, form.table, maxBytes);
      checkPerHour(plugin.id, form.name, perHour);
      const isOpen = formSwitch(c, form);
      const photos = checkFormPhotos(c, form);
      const inbox = checkInbox(c, form);
      const store: FormStore<I> = {
        name: form.name,
        table: form.table,
        fields: form.fields,
        isOpen,
        ...(photos && { photos: { max: photos.max, folder: photoFolder(plugin.id, form.name) } }),
        ...(inbox && {
          inbox: {
            statuses: inbox.statuses,
            post: inbox.post,
            statusAt: hasColumn(plugin.migrations, form.table, "status_at"),
          },
        }),
      };
      if (inbox) {
        plugin.inboxes.push({ ...inbox, permission: form.inbox?.permission ?? "" });
        plugin.adminRoutes.push(...inboxRoutes(c, store, form));
      }
      const status = inbox?.statuses[0];
      plugin.publicForms.push({
        name: form.name,
        maxBytes,
        ...(photos && {
          photos: {
            maxBytes: photos.max * photos.maxBytes,
            permission: photos.permission,
            read: (storage, name) => readPhoto(storage, photoFolder(plugin.id, form.name), name),
          },
        }),
        submit: (call) =>
          submitEntry(
            c,
            form,
            { ...(photos && { photos }), ...(status && { status }), perHour, isOpen },
            call,
          ),
      });
      return store;
    },
  };
}
