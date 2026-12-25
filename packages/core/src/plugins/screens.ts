import {
  BaseRevisionSchema,
  type Permission,
  type PluginScreen,
  type PluginScreenField,
  PluginScreenSchema,
} from "@pagewell/schemas";
import type { Actor } from "../actor.js";
import { listItemRevisions, restoreItemRevision } from "../modules/items/items.history.js";
import {
  getItem,
  listItems,
  publishItem,
  saveItemDraft,
  unpublishItem,
} from "../modules/items/items.service.js";
import { deleteItemForever, listTrashedItems, restoreItem, trashItem } from "../modules/items/items.trash.js";
import { getSettings } from "../modules/settings/settings.service.js";
import { requirePermission } from "../permissions/permissions.js";
import { type Collector, fail, pluginDeps } from "./context.js";
import type { ContentType, PluginContext, PluginDeps } from "./contract.js";
import { parseOrThrow } from "./parse.js";
import { offPluginRoute, pluginIsOn } from "./state-check.js";

type Call = { body: unknown; params: Record<string, string>; deps: PluginDeps; actor: Actor };
type ScreenRoute = {
  method: "GET" | "POST" | "DELETE";
  path: string;
  permission: Permission;
  run(call: Call): Promise<unknown>;
};

/**
 * The list and the form need the site's languages to offer a locale for a new item. `page`: the type
 * has a public page, so a draft can get a guest preview link; `mainLocale` is set for an item of every
 * language (`itemLocale: "main"`), whose page shows in each site language only when saved in that one.
 */
async function listAnswer(deps: PluginDeps, actor: Actor, type: ContentType) {
  const { settings } = await getSettings(deps);
  const mainLocale = type.page?.itemLocale === "main" ? settings.defaultLocale : null;
  const page = type.page ? { mainLocale } : null;
  return { items: await listItems(deps, actor, type), locales: settings.locales, page };
}

/** The trash of one screen (ADR 0077), with the type's `publish` permission. `DELETE` is for good. */
function trashRoutes(name: string, type: ContentType): ScreenRoute[] {
  const item = `/screens/${name}/items/:id`;
  const permission = type.publish;
  const on =
    (change: typeof trashItem) =>
    ({ deps, actor, params }: Call) =>
      change(deps, actor, type, params.id ?? "");
  return [
    {
      method: "GET",
      path: `/screens/${name}/trash`,
      permission,
      run: async (c) => ({ items: await listTrashedItems(c.deps, c.actor, type) }),
    },
    { method: "POST", path: `${item}/trash`, permission, run: on(trashItem) },
    { method: "POST", path: `${item}/restore`, permission, run: on(restoreItem) },
    { method: "DELETE", path: item, permission, run: on(deleteItemForever) },
  ];
}

/** The older versions of an item (ADR 0079), with the type's `edit` permission: bringing one back is a draft. */
function versionRoutes(name: string, type: ContentType): ScreenRoute[] {
  const path = `/screens/${name}/items/:id/revisions`;
  const permission = type.edit;
  return [
    {
      method: "GET",
      path,
      permission,
      run: ({ deps, actor, params }) => listItemRevisions(deps, actor, type, params.id ?? ""),
    },
    {
      method: "POST",
      path: `${path}/:revisionId/restore`,
      permission,
      run: ({ deps, actor, params, body }) => {
        const { baseRevision } = parseOrThrow(BaseRevisionSchema, body ?? {}, "Invalid version");
        const { id = "", revisionId = "" } = params;
        return restoreItemRevision(deps, actor, type, id, revisionId, baseRevision);
      },
    },
  ];
}

/** The routes of one screen: list, read, save a draft, publish, take off the site, older versions, trash. */
function screenRoutes(name: string, type: ContentType): ScreenRoute[] {
  const base = `/screens/${name}/items`;
  const id = (call: Call) => call.params.id ?? "";
  return [
    { method: "GET", path: base, permission: type.edit, run: (c) => listAnswer(c.deps, c.actor, type) },
    {
      method: "GET",
      path: `${base}/:id`,
      permission: type.edit,
      run: (c) => getItem(c.deps, c.actor, type, id(c)),
    },
    // `saveItemDraft` parses the body itself: address strictly, data with the type's own schema.
    {
      method: "POST",
      path: base,
      permission: type.edit,
      run: (c) => saveItemDraft(c.deps, c.actor, type, c.body),
    },
    {
      method: "POST",
      path: `${base}/:id/publish`,
      permission: type.publish,
      run: (c) => {
        const { baseRevision } = parseOrThrow(BaseRevisionSchema, c.body ?? {}, "Invalid publish");
        return publishItem(c.deps, c.actor, type, id(c), baseRevision);
      },
    },
    {
      method: "POST",
      path: `${base}/:id/unpublish`,
      permission: type.publish,
      run: (c) => unpublishItem(c.deps, c.actor, type, id(c)),
    },
    ...versionRoutes(name, type),
    ...trashRoutes(name, type),
  ];
}

/**
 * Field keys are unique; `choices` go with a choice or a list of choices, `item` with `list` and
 * `fields` with `group`, each checked the same way (a screen's form or a settings form).
 */
export function checkScreenFields(id: string, what: string, fields: readonly PluginScreenField[]): void {
  if (new Set(fields.map((f) => f.key)).size !== fields.length)
    fail(id, `${what}: a field key is used twice`);
  for (const f of fields) {
    const picks = f.kind === "choice" || (f.kind === "list" && f.item === "choice");
    if (picks !== Boolean(f.choices)) fail(id, `${what}: choices go with choice`);
    if ((f.kind === "list") !== Boolean(f.item)) fail(id, `${what}: item goes with list`);
    if (f.maxItems !== undefined && f.kind !== "list") fail(id, `${what}: maxItems goes with list`);
    if ((f.kind === "group") !== Boolean(f.fields)) fail(id, `${what}: fields go with group`);
    if (f.fields) checkScreenFields(id, `${what} ${f.key}`, f.fields);
  }
}

/** `/apps/<plugin id>/settings` and `/apps/<plugin id>/inbox/<form>` are core screens. */
export function checkScreenName(id: string, name: string): void {
  if (name === "settings" || name === "inbox") fail(id, `the screen name ${name} is taken`);
}

/**
 * `screens.add`: an admin screen for one of the plugin's own content types. Core adds its routes
 * under `/screens/<name>/items` with the type's permissions and the plugin-on check; the admin
 * panel draws the list and the form from the field list, so the plugin ships no admin code.
 */
export function screens({ plugin, claim }: Collector): PluginContext["screens"] {
  return {
    add({ type, ...def }) {
      const parsed = PluginScreenSchema.safeParse(def);
      if (!parsed.success) fail(plugin.id, `invalid screen: ${def.name}`);
      const screen: PluginScreen = parsed.data;
      if (!plugin.contentTypes.includes(type))
        fail(plugin.id, `screen ${screen.name}: register its content type first`);
      checkScreenName(plugin.id, screen.name);
      checkScreenFields(plugin.id, `screen ${screen.name}`, screen.fields);
      const hidden = screen.fields.find((f) => type.serverFields?.includes(f.key));
      if (hidden) fail(plugin.id, `screen ${screen.name}: ${hidden.key} is a server-only field`);
      claim(`screen ${screen.name}`);
      plugin.screens.push(screen);
      for (const route of screenRoutes(screen.name, type)) {
        claim(`admin route ${route.method} ${route.path}`);
        plugin.adminRoutes.push({
          ...route,
          async run(call) {
            if (!(await pluginIsOn(call.deps, plugin.id))) throw offPluginRoute();
            requirePermission(call.actor, route.permission);
            return route.run({ ...call, deps: pluginDeps(call.deps) });
          },
        });
      }
    },
  };
}
