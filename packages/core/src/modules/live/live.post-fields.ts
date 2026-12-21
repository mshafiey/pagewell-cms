import type { Settings } from "@pagewell/schemas";
import { and, eq, inArray } from "drizzle-orm";
import { postPluginFields, posts } from "../../db/schema/index.js";
import { allPluginPostFields } from "../../plugins/post-fields.js";
import { isPluginOn } from "../../plugins/state.js";
import { livePost, type ReadDeps } from "./live.rules.js";

// Plugin fields of a live post (ADR 0056): for public pages and the structured-data hook. Read only
// through the live post (published, not trashed), from plugins that are on, and parsed again by each
// plugin's schema, so a value an older schema wrote never reaches a page.

/** Plugin id → that plugin's fields of one live post. */
export type LivePostFields = Readonly<Record<string, Readonly<Record<string, unknown>>>>;

/** The plugin fields of one live post. One query; none when no plugin that is on declares post fields. */
export async function listLivePostFields(
  deps: ReadDeps,
  settings: Pick<Settings, "plugins">,
  postId: string,
): Promise<LivePostFields> {
  const on = allPluginPostFields().filter((e) => isPluginOn(settings.plugins, e.pluginId));
  if (on.length === 0) return {};
  const rows = await deps.db
    .select({ pluginId: postPluginFields.pluginId, data: postPluginFields.data })
    .from(postPluginFields)
    .innerJoin(posts, eq(posts.id, postPluginFields.postId))
    .where(
      and(
        livePost,
        eq(postPluginFields.postId, postId),
        inArray(
          postPluginFields.pluginId,
          on.map((e) => e.pluginId),
        ),
      ),
    );
  const out: Record<string, Record<string, unknown>> = {};
  for (const row of rows) {
    const parsed = on.find((e) => e.pluginId === row.pluginId)?.schema.safeParse(row.data);
    if (parsed?.success) out[row.pluginId] = parsed.data;
  }
  return out;
}
