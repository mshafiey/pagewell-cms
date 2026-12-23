import { type ExportRows, SiteExportFileSchema } from "@pagewell/schemas";
import { sql } from "drizzle-orm";
import { type BatchStatement, batchGuard, type Db, runGuarded } from "../../db/db.js";
import { settings } from "../../db/schema/index.js";
import type { Deps } from "../../deps.js";
import { AppError } from "../../errors.js";
import type { PluginRegistry } from "../../plugins/installed.js";
import { insertAuditRow } from "../audit/audit.repo.js";
import { auditRow } from "../audit/audit.service.js";
import { siteVersionBump } from "../live/site-version.js";
import { CONTENT_TABLES } from "../sandbox/sandbox.repo.js";
import { rebuildWholeIndex } from "../search/search.rebuild.js";
import { loadStoredSettings } from "../settings/settings.load.js";
import { cacheSettings } from "../settings/settings.service.js";
import { EXPORT_TABLES } from "./backup.repo.js";
import { accountsHere, assignAuthors } from "./restore.authors.js";
import { checkContent, checkSections } from "./restore.content.js";
import { checkPluginRows, missingPlugins, skipMissingPlugins } from "./restore.plugins.js";
import { checkReferences, type Findings, issueText, plain, readRows } from "./restore.rows.js";
import { checkSettings } from "./restore.settings.js";

/** A site with a row in any of these is not empty. The owner account and the settings of a new site do not count. */
const NOT_EMPTY = [...CONTENT_TABLES, "themes", "business_profile", "form_messages", "site_draft"];
/** SQL that is 1 on an empty site: also the guard of an import another tool writes (the CLI, for Cloudflare). */
export const SITE_IS_EMPTY = `NOT (${NOT_EMPTY.map((t) => `EXISTS (SELECT 1 FROM ${t})`).join(" OR ")})`;
const isEmpty = sql.raw(SITE_IS_EMPTY);

export type SiteImport =
  /** Nothing was written. Every problem of the file, in plain words. */
  | { ok: false; problems: string[] }
  /** `counts`: rows written per table. `notes`: what was left out or changed. */
  | { ok: true; counts: Record<string, number>; notes: string[] };

const notEmpty = () =>
  new AppError("conflict", "This site has content already. An import needs a new, empty site");

/** Every check of the file, before anything is written. */
function checkExport(file: unknown, registry: PluginRegistry, found: Findings) {
  const outside = SiteExportFileSchema.safeParse(file);
  if (!outside.success) {
    found.problems.push(...outside.error.issues.map((issue) => issueText(issue)));
    return null;
  }
  const { tables } = outside.data;
  const rows = readRows(tables, found);
  // A row that could not be read would make every reference to it look broken.
  if (found.problems.length > 0) return null;
  const missing = missingPlugins(rows, registry);
  skipMissingPlugins(rows, missing, found.notes);
  checkSettings(rows, registry, found);
  checkReferences(rows, found.problems);
  checkContent(rows, found.problems);
  checkSections(rows, missing, found);
  checkPluginRows(rows, registry, found.problems);
  return { rows, users: tables.users ?? [] };
}

/** All rows as one batch: foreign keys are checked at its end, so the order of the tables does not matter. */
function insertStatements(db: Db, rows: ExportRows): BatchStatement[] {
  return [
    db.run(sql`PRAGMA defer_foreign_keys = on`),
    db.delete(settings),
    ...Object.entries(rows).flatMap(([name, list]) =>
      list.map((row) => db.insert(EXPORT_TABLES[name as keyof ExportRows]).values(row as never)),
    ),
  ];
}

/**
 * Fills an empty site from an export file (ADR 0082): all of it or, with a list of problems, nothing. The file is
 * untrusted. Accounts, passwords and secrets never come from it. Afterwards the search index is built again; the
 * media files are a second step (the CLI copies them). For whoever runs the host only: it checks no actor, so
 * never call it from a route or a tool.
 */
export async function importSite(
  deps: Deps,
  file: unknown,
  registry: PluginRegistry = [],
): Promise<SiteImport> {
  const { db } = deps;
  const state = await db.get<{ empty: number }>(sql`SELECT ${isEmpty} AS empty`);
  if (state?.empty !== 1) throw notEmpty();
  const people = await accountsHere(db);
  const found: Findings = { problems: [], notes: [] };
  const checked = checkExport(file, registry, found);
  if (!checked || found.problems.length > 0) return { ok: false, problems: found.problems.map(plain) };
  const { rows, users } = checked;
  assignAuthors(rows, users, people, found.notes);
  const counts = Object.fromEntries(Object.entries(rows).map(([name, list]) => [name, list.length]));
  const written = await runGuarded(db, [
    batchGuard(db, isEmpty),
    ...insertStatements(db, rows),
    siteVersionBump(db, deps.clock.now()),
    insertAuditRow(db, auditRow(deps, null, { action: "site.import", targetType: "site", meta: counts })),
  ]);
  if (!written) throw notEmpty();
  await cacheSettings(deps, await loadStoredSettings(deps));
  await rebuildWholeIndex(
    deps,
    registry.flatMap((plugin) => plugin.contentTypes),
  );
  return { ok: true, counts, notes: found.notes.map(plain) };
}
