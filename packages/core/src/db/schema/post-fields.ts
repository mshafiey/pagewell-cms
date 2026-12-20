import { primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { json } from "./columns.js";
import { posts } from "./content.js";

/**
 * Extra typed fields a plugin adds to core posts (a corrections note), one row per post and plugin.
 * `data` fits the plugin's own schema when saved; removed with the post.
 */
export const postPluginFields = sqliteTable(
  "post_plugin_fields",
  {
    postId: text("post_id")
      .notNull()
      .references(() => posts.id, { onDelete: "cascade" }),
    pluginId: text("plugin_id").notNull(),
    data: json<Record<string, unknown>>("data").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (t) => [primaryKey({ columns: [t.postId, t.pluginId] })],
);
