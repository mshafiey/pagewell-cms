import { type InboxEntry, InboxListQuerySchema, InboxStatusInputSchema } from "@pagewell/schemas";
import { sql } from "drizzle-orm";
import type { Actor } from "../actor.js";
import { can, noPermission, requirePermission } from "../permissions/permissions.js";
import { type Collector, pluginDeps } from "./context.js";
import type { FormStore, PluginDeps, PluginPublicForm } from "./contract.js";
import { photoNames } from "./form-photos.js";
import { getInboxEntry, listInboxPage, setInboxStatus, tableOf } from "./inbox.js";
import { entryToPost } from "./inbox-posts.js";
import type { InstalledAdminRoute } from "./installed.js";
import { parseOrThrow } from "./parse.js";
import { offPluginRoute, pluginIsOn } from "./state-check.js";

// The admin routes of a form inbox (ADR 0050): people with the inbox's permission, never the AI.

type Call = {
  body: unknown;
  params: Record<string, string>;
  query?: URLSearchParams;
  deps: PluginDeps;
  actor: Actor;
};
type Route = { method: InstalledAdminRoute["method"]; path: string; run(call: Call): Promise<unknown> };

/**
 * The names of the entries' private photos (ADR 0051), only for a person who may see them (the form's
 * photo permission). One query; the files come from the form's own photo route.
 */
async function withPhotos<E extends InboxEntry>(
  c: Call,
  form: FormStore,
  permission: string | undefined,
  list: E[],
) {
  if (!form.photos || !permission || !can(c.actor, permission) || list.length === 0) return list;
  const rows = await c.deps.db.all<{ id: string; photos: string | null }>(
    sql`SELECT id, photos FROM ${tableOf(form)} WHERE id IN (SELECT value FROM json_each(${JSON.stringify(list.map((e) => e.id))}))`,
  );
  const names = new Map(rows.map((r) => [r.id, photoNames(r.photos)]));
  return list.map((e) => ({ ...e, photos: names.get(e.id) ?? [] }));
}

function routesOf<I>(form: FormStore<I>, def: PluginPublicForm<I>): Route[] {
  const base = `/inbox/${form.name}/entries`;
  const id = (c: Call) => c.params.id ?? "";
  const status = (c: Call) => parseOrThrow(InboxStatusInputSchema, c.body, "Invalid input").status;
  const seer = def.photos?.permission;
  const one = async (c: Call, entry: Promise<InboxEntry>) =>
    (await withPhotos(c, form, seer, [await entry]))[0];
  const routes: Route[] = [
    {
      method: "GET",
      path: base,
      run: async (c) => {
        const query = parseOrThrow(InboxListQuerySchema, Object.fromEntries(c.query ?? []), "Invalid query");
        const page = await listInboxPage(c.deps, form, query);
        return { ...page, items: await withPhotos(c, form, seer, page.items) };
      },
    },
    { method: "GET", path: `${base}/:id`, run: (c) => one(c, getInboxEntry(c.deps, form, id(c))) },
    {
      method: "PUT",
      path: `${base}/:id`,
      run: (c) => one(c, setInboxStatus(c.deps, c.actor, form, id(c), status(c))),
    },
  ];
  if (def.inbox?.post)
    routes.push({
      method: "POST",
      path: `${base}/:id/post`,
      run: (c) => one(c, entryToPost(c.deps, c.actor, form, def, id(c))),
    });
  return routes;
}

/**
 * The inbox routes under `/inbox/<form>/entries`: plugin on, a person (never the AI: entries are
 * visitors' words) with the inbox's permission.
 */
export function inboxRoutes<I>(
  c: Collector,
  form: FormStore<I>,
  def: PluginPublicForm<I>,
): InstalledAdminRoute[] {
  const permission = def.inbox?.permission ?? "";
  return routesOf(form, def).map((route) => {
    c.claim(`admin route ${route.method} ${route.path}`);
    return {
      method: route.method,
      path: route.path,
      permission,
      async run(call) {
        if (!(await pluginIsOn(call.deps, c.plugin.id))) throw offPluginRoute();
        requirePermission(call.actor, permission);
        if (call.actor.type === "ai") throw noPermission();
        return route.run({ ...call, deps: pluginDeps(call.deps) });
      },
    };
  });
}
