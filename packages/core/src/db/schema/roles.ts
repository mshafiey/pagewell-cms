import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { flag } from "./columns.js";
import { users } from "./users.js";

/** The roles a user can have (`RoleSchema`). What each role may do is code, not rows. */
export const roles = sqliteTable("roles", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  /** Higher means more power: nobody grants a role above their own. */
  rank: integer("rank").notNull(),
  builtin: flag("builtin"),
});

/** One role per user, so the user id is the key. */
export const userRoles = sqliteTable("user_roles", {
  userId: text("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  roleId: text("role_id")
    .notNull()
    .references(() => roles.id),
});
