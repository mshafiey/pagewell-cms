import { sql } from "drizzle-orm";
import { blob, check, index, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { createdAt, id, json } from "./columns.js";

export const users = sqliteTable(
  "users",
  {
    id: id(),
    /** The sign-in name, lowercased (`UsernameSchema`). Every user has one; many have no email. */
    username: text("username").notNull().unique(),
    /** Optional, stored lowercased (`EmailSchema`). Only needed for email links. */
    email: text("email").unique(),
    displayName: text("display_name").notNull(),
    status: text("status", { enum: ["active", "disabled"] })
      .notNull()
      .default("active"),
    createdAt: createdAt(),
    lastLoginAt: text("last_login_at"),
  },
  (t) => [
    check("users_username_lower", sql`${t.username} = lower(${t.username})`),
    check("users_email_lower", sql`${t.email} IS NULL OR ${t.email} = lower(${t.email})`),
  ],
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
  /**
   * Password tries since the last success (counted before the hash, reset on success). After a few,
   * `locked_until` makes the next try wait a little longer each time; never a long lock.
   */
  failedAttempts: integer("failed_attempts").notNull().default(0),
  lockedUntil: text("locked_until"),
  updatedAt: text("updated_at").notNull(),
});

/**
 * One-time links: sign-in, invite and reset by email; the reset an owner or the hosting makes; the first-owner setup
 * link; and the external sign-in link a plugin asks for. Only the SHA-256 of the token is stored;
 * using a link deletes its row (`DELETE … RETURNING`, so one use). A setup link has no user yet.
 */
export const loginLinks = sqliteTable(
  "login_links",
  {
    id: id(),
    userId: text("user_id").references(() => users.id, { onDelete: "cascade" }),
    purpose: text("purpose", {
      enum: ["login", "invite", "reset", "owner_reset", "host_reset", "setup", "external"],
    }).notNull(),
    tokenHash: text("token_hash").notNull().unique(),
    createdAt: createdAt(),
    expiresAt: text("expires_at").notNull(),
  },
  (t) => [
    index("login_links_user").on(t.userId, t.purpose),
    check("login_links_setup_has_no_user", sql`(${t.purpose} = 'setup') = (${t.userId} IS NULL)`),
  ],
);

/**
 * Recovery codes: the way back in without email. HMAC-SHA256 (server key) of each unused code;
 * one code resets the password once. Shown once when made, never stored in plain text.
 */
export const recoveryCodes = sqliteTable("recovery_codes", {
  userId: text("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  codeHashes: json<string[]>("code_hashes").notNull(),
  createdAt: createdAt(),
});

/**
 * An identity on another service (for example a chat app) linked to a user, so a plugin can ask
 * for a one-time sign-in link for that user. `last_request_at` is the time of the last signed
 * request: a request is accepted only if it is newer, so a copied request cannot be replayed.
 */
export const externalIdentities = sqliteTable(
  "external_identities",
  {
    provider: text("provider").notNull(),
    subject: text("subject").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
    lastRequestAt: text("last_request_at"),
  },
  (t) => [primaryKey({ columns: [t.provider, t.subject] }), index("external_identities_user").on(t.userId)],
);

/**
 * Failed password sign-ins per client network (keyed hash of the IP, IPv6 by /64) in a fixed
 * window. Past the limit that network gets no password sign-in until the window ends; the delay
 * per account stays short, so a stranger cannot keep the real owner out.
 */
export const loginFailures = sqliteTable(
  "login_failures",
  {
    ipHash: text("ip_hash").primaryKey(),
    failures: integer("failures").notNull(),
    windowStart: text("window_start").notNull(),
  },
  (t) => [index("login_failures_window").on(t.windowStart)],
);
