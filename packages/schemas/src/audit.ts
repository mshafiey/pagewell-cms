import { z } from "zod";
import { DateTimeSchema, IdSchema } from "./common.js";
import { PaginationQuerySchema } from "./pagination.js";

const AuditActorTypeSchema = z.enum(["user", "ai", "system"]);

/** `resource.verb`, e.g. `post.update`. */
export const AuditActionSchema = z
  .string()
  .max(64)
  .regex(/^[a-z][a-z0-9_]*\.[a-z][a-z0-9_]*$/, "Invalid action");

export const AuditEntrySchema = z.object({
  id: IdSchema,
  actorType: AuditActorTypeSchema,
  actorId: IdSchema.nullable(),
  action: AuditActionSchema,
  targetType: z.string().max(40).nullable(),
  targetId: z.string().max(64).nullable(),
  viaAi: z.boolean(),
  meta: z.record(z.string(), z.unknown()).nullable(),
  createdAt: DateTimeSchema,
});
export type AuditEntry = z.infer<typeof AuditEntrySchema>;

/** Filters for the list API. The cursor comes from `PaginationQuerySchema` (keyset on time + id). */
export const AuditListQuerySchema = PaginationQuerySchema.extend({
  /** `<createdAt>|<id>`, made by the list API. */
  cursor: z
    .string()
    .regex(/^[0-9T:.-]+Z\|[0-9A-HJKMNP-TV-Z]{26}$/, "Invalid cursor")
    .optional(),
  actorId: IdSchema.optional(),
  action: AuditActionSchema.optional(),
  targetType: z.string().max(40).optional(),
  targetId: z.string().max(64).optional(),
  from: DateTimeSchema.optional(),
  to: DateTimeSchema.optional(),
});
export type AuditListQuery = z.infer<typeof AuditListQuerySchema>;
