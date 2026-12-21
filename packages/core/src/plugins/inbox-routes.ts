import { InboxStatusInputSchema } from "@pagewell/schemas";
import type { Actor } from "../actor.js";
import { AppError } from "../errors.js";
import { requirePermission } from "../permissions/permissions.js";
import { type Collector, pluginDeps } from "./context.js";
import type { FormStore, PluginDeps, PluginPublicForm } from "./contract.js";
import { getInboxEntry, listInboxEntries, setInboxStatus } from "./inbox.js";
import { entryToPost } from "./inbox-posts.js";
import type { InstalledAdminRoute } from "./installed.js";
import { parseOrThrow } from "./parse.js";
import { offPluginRoute, pluginIsOn } from "./state-check.js";

// The admin routes of a form inbox (ADR 0050): people with the inbox's permission, never the AI.

type Call = { body: unknown; params: Record<string, string>; deps: PluginDeps; actor: Actor };
type Route = { method: InstalledAdminRoute["method"]; path: string; run(call: Call): Promise<unknown> };

function routesOf<I>(form: FormStore<I>, def: PluginPublicForm<I>): Route[] {
  const base = `/inbox/${form.name}/entries`;
  const id = (c: Call) => c.params.id ?? "";
  const status = (c: Call) => parseOrThrow(InboxStatusInputSchema, c.body, "Invalid input").status;
  const routes: Route[] = [
    { method: "GET", path: base, run: async (c) => ({ items: await listInboxEntries(c.deps, form) }) },
    { method: "GET", path: `${base}/:id`, run: (c) => getInboxEntry(c.deps, form, id(c)) },
    {
      method: "PUT",
      path: `${base}/:id`,
      run: (c) => setInboxStatus(c.deps, c.actor, form, id(c), status(c)),
    },
  ];
  if (def.inbox?.post)
    routes.push({
      method: "POST",
      path: `${base}/:id/post`,
      run: (c) => entryToPost(c.deps, c.actor, form, def, id(c)),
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
        if (call.actor.type === "ai")
          throw new AppError("forbidden", "You do not have permission to do this");
        return route.run({ ...call, deps: pluginDeps(call.deps) });
      },
    };
  });
}
