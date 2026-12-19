import { sql } from "drizzle-orm";
import { blob, check, index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { createdAt, id, json } from "./columns.js";

export const users = sqliteTable(
  "users",
  {
    id: id(),
    /** Stored lowercased (`EmailSchema`). */
    email: text("email").notNull().unique(),
    displayName: text("display_name").notNull(),
    status: text("status", { enum: ["active", "disabled"] })
      .notNull()
      .default("active"),
    createdAt: createdAt(),
    lastLoginAt: text("last_login_at"),
  },
  (t) => [check("users_email_lower", sql`${t.email} = lower(${t.email})`)],
);

export const passkeys = sqliteTable(
  "passkeys",
  {
    /** WebAuthn credential id, base64url. */
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    publicKey: blob("public_key", { mode: "buffer" }).notNull(),
    counter: integer("counter").notNull().default(0),
    transports: json<string[]>("transports"),
    name: text("name").notNull(),
    createdAt: createdAt(),
    lastUsedAt: text("last_used_at"),
  },
  (t) => [index("passkeys_user").on(t.userId)],
);

export const totpSecrets = sqliteTable("totp_secrets", {
  userId: text("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  /** AES-GCM with a server key, versioned for key rotation: `v1:<iv>:<ciphertext>`. */
  secretEnc: text("secret_enc").notNull(),
  /** HMAC-SHA256 (server key) of each unused backup code. */
  backupCodeHashes: json<string[]>("backup_code_hashes").notNull(),
  /** Last accepted TOTP time step: a code is accepted only for a later step (no replay). */
  lastUsedStep: integer("last_used_step"),
  confirmedAt: text("confirmed_at"),
  createdAt: createdAt(),
  /** Wrong codes in a row, reset on success; too many set `locked_until` (no brute force of 6 digits). */
  failedAttempts: integer("failed_attempts").notNull().default(0),
  lockedUntil: text("locked_until"),
});

export const sessions = sqliteTable(
  "sessions",
  {
    id: id(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** SHA-256 of the cookie token; the token itself is never stored. */
    tokenHash: text("token_hash").notNull().unique(),
    createdAt: createdAt(),
    lastSeenAt: text("last_seen_at").notNull(),
    expiresAt: text("expires_at").notNull(),
    revokedAt: text("revoked_at"),
    /** HMAC-SHA256 of the client IP with a server key (a plain hash of an IPv4 can be reversed). */
    ipHash: text("ip_hash"),
    userAgent: text("user_agent"),
  },
  (t) => [index("sessions_user").on(t.userId, t.revokedAt)],
);

/**
 * Single-use WebAuthn challenges. In the database, not in `Kv`: using one must be atomic and
 * strongly consistent (`DELETE … RETURNING`), or a challenge could be replayed.
 */
export const authChallenges = sqliteTable(
  "auth_challenges",
  {
    id: id(),
    purpose: text("purpose", { enum: ["register", "login"] }).notNull(),
    /** base64url, as sent to the browser. */
    challenge: text("challenge").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: text("expires_at").notNull(),
  },
  (t) => [index("auth_challenges_expires").on(t.expiresAt)],
);

/**
 * One password per user. A separate table, so user lists and joins never carry the hash.
 * `hash` names the algorithm, pepper version and cost: `pbkdf2-sha256$p1$<iterations>$<salt>$<hash>`.
 */
export const userPasswords = sqliteTable("user_passwords", {
  userId: text("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  hash: text("hash").notNull(),
  /** Wrong passwords in a row, reset on success; too many set `locked_until` (the reply stays the same). */
  failedAttempts: integer("failed_attempts").notNull().default(0),
  lockedUntil: text("locked_until"),
  updatedAt: text("updated_at").notNull(),
});

/**
 * One-time email links: sign-in, invite (sets a password) and password reset. Only the SHA-256
 * of the token is stored; using a link deletes its row (`DELETE … RETURNING`, so one use).
 */
export const loginLinks = sqliteTable(
  "login_links",
  {
    id: id(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    purpose: text("purpose", { enum: ["login", "invite", "reset"] }).notNull(),
    tokenHash: text("token_hash").notNull().unique(),
    createdAt: createdAt(),
    expiresAt: text("expires_at").notNull(),
  },
  (t) => [index("login_links_user").on(t.userId, t.purpose)],
);
