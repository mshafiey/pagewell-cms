import { index, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import { createdAt, id, json } from "./columns.js";
import { users } from "./users.js";

// MCP OAuth. The database keeps clients and consents; short-lived codes and access tokens live
// in `Kv`, keyed by their SHA-256. `/mcp` re-checks `oauth_grants.revoked_at` on every request.
// Clients are revoked, never deleted (the foreign key is `restrict`), so consents keep their history.
export const oauthClients = sqliteTable("oauth_clients", {
  id: id(),
  name: text("name").notNull(),
  redirectUris: json<string[]>("redirect_uris").notNull(),
  createdAt: createdAt(),
  revokedAt: text("revoked_at"),
});

/** A user's consent for one client. Revoking it ends that client's access. */
export const oauthGrants = sqliteTable(
  "oauth_grants",
  {
    id: id(),
    clientId: text("client_id")
      .notNull()
      .references(() => oauthClients.id, { onDelete: "restrict" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    scopes: json<string[]>("scopes").notNull(),
    createdAt: createdAt(),
    revokedAt: text("revoked_at"),
    /** SHA-256 (hex) of the one refresh token that may be used next; an older one revokes the grant. */
    refreshHash: text("refresh_hash"),
  },
  (t) => [
    uniqueIndex("oauth_grants_client_user").on(t.clientId, t.userId),
    index("oauth_grants_user").on(t.userId),
  ],
);
