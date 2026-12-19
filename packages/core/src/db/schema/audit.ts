import { sql } from "drizzle-orm";
import { check, index, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { createdAt, flag, id, json } from "./columns.js";

// Append-only: triggers in the baseline migration block UPDATE, and DELETE within one year.
// No foreign keys on purpose: entries must outlive the users and content they name.
export const auditLog = sqliteTable(
  "audit_log",
  {
    id: id(),
    actorType: text("actor_type", { enum: ["user", "ai", "system"] }).notNull(),
    actorId: text("actor_id"),
    /** For example `post.update`. */
    action: text("action").notNull(),
    targetType: text("target_type"),
    targetId: text("target_id"),
    viaAi: flag("via_ai"),
    /** HMAC-SHA256 of the client IP with a server key (never the raw IP). */
    ipHash: text("ip_hash"),
    /** Small context only. Never secrets, tokens or raw personal data. */
    meta: json<Record<string, unknown>>("meta"),
    createdAt: createdAt(),
  },
  (t) => [
    index("audit_log_time").on(t.createdAt, t.id),
    index("audit_log_target").on(t.targetType, t.targetId, t.createdAt, t.id),
    index("audit_log_actor").on(t.actorId, t.createdAt, t.id),
    check("audit_log_actor_known", sql`${t.actorType} = 'system' OR ${t.actorId} IS NOT NULL`),
    check("audit_log_ai_flag", sql`${t.actorType} <> 'ai' OR ${t.viaAi} = 1`),
  ],
);
