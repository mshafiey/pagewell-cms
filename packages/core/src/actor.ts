import type { Role } from "@pagewell/schemas";

/**
 * Who performs an action. Services take it as a parameter and check permissions with it.
 * `role` is the user's role, read with the session. `ai` is an MCP client acting for a user:
 * it may create and edit drafts only (ADR 0007), and the audit log marks its actions "via AI".
 */
export type Actor =
  | { type: "user"; userId: string; role: Role }
  /** `grantId`: the connection behind the token, for checks that must run again later. */
  | { type: "ai"; userId: string; role: Role; clientId: string; grantId?: string };
