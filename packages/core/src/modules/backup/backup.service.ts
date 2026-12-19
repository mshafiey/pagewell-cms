import type { ExportPart, MediaVariantWidth, SiteExport, SiteExportPart } from "@pagewell/schemas";
import type { Actor } from "../../actor.js";
import type { Deps } from "../../deps.js";
import { purgeOldAudit, recordAudit } from "../audit/audit.service.js";
import { allKeys } from "../media/media.rules.js";
import { purgeDeletedMedia } from "../media/media.service.js";
import { requireHumanPermission } from "../site-changed.js";
import { EXPORT_PART_NAMES, readExportPart } from "./backup.repo.js";

/** Joins the parts (any order) into one export file. The admin's "Export all" builds the same `SiteExport`. */
function joinExportParts(parts: SiteExportPart[], exportedAt: string): SiteExport {
  return {
    format: "pagewell-export",
    version: 1,
    exportedAt,
    tables: Object.assign({}, ...parts.map((p) => p.tables)),
    mediaFiles: parts.flatMap((p) => p.mediaFiles),
  };
}

/** Weekly backups rotate over this many storage keys, so old ones are overwritten without listing the bucket. */
export const BACKUP_SLOTS = 4;

async function readPart(deps: Deps, part: ExportPart): Promise<SiteExportPart> {
  const tables = await readExportPart(deps.db, part);
  const media = (tables.media ?? []) as { key: string; variants: MediaVariantWidth[] }[];
  return { part, exportedAt: deps.clock.now(), tables, mediaFiles: media.flatMap(allKeys) };
}

/** "Export all" in the admin, one part per request: people with `settings:manage` only, never the AI. */
export async function exportSitePart(deps: Deps, actor: Actor, part: ExportPart): Promise<SiteExportPart> {
  requireHumanPermission(actor, "settings:manage");
  const data = await readPart(deps, part);
  await recordAudit(deps, actor, { action: "site.export", targetType: "site", meta: { part } });
  return data;
}

/** `backups/weekly-<0..3>.json`: the slot moves on once a week (weeks counted from 1970-01-01). */
export function backupKey(nowIso: string): string {
  const week = Math.floor(Date.parse(nowIso) / (7 * 86_400_000));
  return `backups/weekly-${week % BACKUP_SLOTS}.json`;
}

/** System job (weekly): writes the whole export to storage, then purges old media and audit rows. */
export async function runWeeklyBackup(deps: Deps): Promise<{ key: string; media: number; audit: number }> {
  const parts = await Promise.all(EXPORT_PART_NAMES.map((part) => readPart(deps, part)));
  const data = joinExportParts(parts, deps.clock.now());
  const key = backupKey(data.exportedAt);
  const body = new TextEncoder().encode(JSON.stringify(data));
  await deps.storage.put(key, body.buffer as ArrayBuffer, { contentType: "application/json" });
  const media = await purgeDeletedMedia(deps);
  const audit = await purgeOldAudit(deps);
  await recordAudit(deps, null, { action: "site.backup", targetType: "site", meta: { key, media, audit } });
  return { key, media, audit };
}
