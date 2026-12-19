import { index, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { createdAt, id } from "./columns.js";

/**
 * Messages from the public contact form and newsletter sign-ups (`kind` newsletter: empty name
 * and message). Visitors only insert; the admin reads, marks done and deletes them.
 */
export const formMessages = sqliteTable(
  "form_messages",
  {
    id: id(),
    name: text("name").notNull(),
    email: text("email").notNull(),
    message: text("message").notNull(),
    locale: text("locale").notNull(),
    kind: text("kind", { enum: ["contact", "newsletter"] })
      .notNull()
      .default("contact"),
    status: text("status", { enum: ["new", "done"] })
      .notNull()
      .default("new"),
    /** Keyed hash (HMAC) of the sender IP and day, only for the rate limit. Never the raw IP. */
    ipHash: text("ip_hash").notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    index("form_messages_ip_created").on(t.ipHash, t.createdAt),
    index("form_messages_kind_status_created").on(t.kind, t.status, t.createdAt),
  ],
);
