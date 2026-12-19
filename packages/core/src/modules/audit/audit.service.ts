import type { AuditEntry, AuditListQuery } from "@pagewell/schemas";
import type { Actor } from "../../actor.js";
import type { Deps } from "../../deps.js";
import { requirePermission } from "../../permissions/permissions.js";
import { type AuditRow, deleteAuditBefore, insertAuditRow, listAuditRows } from "./audit.repo.js";

export type AuditInput = {
  /** `resource.verb`, for example `post.update`. */
  action: string;
  targetType?: string;
  targetId?: string;
  /** Small context only. Never secrets, tokens or raw personal data. */
  meta?: Record<string, unknown>;
  /** A keyed hash of the client IP, never the IP itself. */
  ipHash?: string;
};

/** `actor`: the person or AI client; `null`: the system (a scheduled job, setup). */
export async function recordAudit(
  deps: Pick<Deps, "db" | "ids" | "clock">,
  actor: Actor | null,
  input: AuditInput,
): Promise<void> {
  await insertAuditRow(deps.db, auditRow(deps, actor, input));
}

/** The row `recordAudit` writes. A service that writes in one batch adds `insertAuditRow` with it. */
export function auditRow(
  deps: Pick<Deps, "ids" | "clock">,
  actor: Actor | null,
  input: AuditInput,
): AuditRow {
  return {
    id: deps.ids.newId(),
    actorType: actor ? actor.type : "system",
    actorId: actor?.userId ?? null,
    viaAi: actor?.type === "ai",
    action: input.action,
    targetType: input.targetType ?? null,
    targetId: input.targetId ?? null,
    meta: input.meta ?? null,
    ipHash: input.ipHash ?? null,
    createdAt: deps.clock.now(),
  };
}

export type AuditPage = { items: AuditEntry[]; nextCursor: string | null };

/** One page of the audit log, newest first. One query. */
export async function listAudit(deps: Deps, actor: Actor, query: AuditListQuery): Promise<AuditPage> {
  requirePermission(actor, "audit:read");
  const rows = await listAuditRows(deps.db, query, query.limit + 1);
  const items = rows.slice(0, query.limit);
  const last = items.at(-1);
  return { items, nextCursor: rows.length > query.limit && last ? `${last.createdAt}|${last.id}` : null };
}

// One year plus two days: the database trigger refuses deletes inside one calendar year
// (366 days after a leap day).
const RETENTION_DAYS = 367;
const DAY_MS = 86_400_000;

/** For a daily job: removes entries older than the retention. Safe to run twice. */
export async function purgeOldAudit(deps: Pick<Deps, "db" | "clock">): Promise<number> {
  const cutoff = new Date(Date.parse(deps.clock.now()) - RETENTION_DAYS * DAY_MS).toISOString();
  return deleteAuditBefore(deps.db, cutoff);
}
