import { normalizeText } from "@pagewell/i18n";
import type { CreateMenuInput, Menu, MenuItem, MenuTarget, UpdateMenuInput } from "@pagewell/schemas";
import type { Actor } from "../../actor.js";
import type { Deps } from "../../deps.js";
import { AppError } from "../../errors.js";
import { requirePermission } from "../../permissions/permissions.js";
import { recordAudit } from "../audit/audit.service.js";
import { assertMayAddContent } from "../content-guard.js";
import { emitSiteChanged, requireHumanPermission } from "../site-changed.js";
import { existingTargetIds, findMenu, insertMenu, listMenuRows, updateMenuItems } from "./menus.repo.js";

type Kind = "page" | "post" | "category";

/** Every link in the menu, parents and children. */
export const menuTargets = (items: MenuItem[]): MenuTarget[] =>
  items.flatMap((i) => [i, ...i.children].map((link) => link.target));

/**
 * Menus link by id: each id must exist and not be in the trash. At most 3 queries, however many
 * links. `known`: ids that exist only in the site preview, so a link may lead to them.
 */
export async function assertTargetsExist(
  deps: Pick<Deps, "db">,
  targets: MenuTarget[],
  what = "A menu link",
  known: ReadonlySet<string> = new Set(),
) {
  const wanted = new Map<Kind, Set<string>>();
  for (const target of targets) {
    if (target.kind === "url" || known.has(target.id)) continue;
    wanted.set(target.kind, (wanted.get(target.kind) ?? new Set()).add(target.id));
  }
  await Promise.all(
    [...wanted].map(async ([kind, ids]) => {
      const found = await existingTargetIds(deps.db, kind, [...ids]);
      if ([...ids].some((id) => !found.has(id))) {
        throw new AppError("validation", `${what} points to a ${kind} that does not exist`);
      }
    }),
  );
}

export const normalizeMenuItems = (items: MenuItem[], locale: Menu["locale"]): MenuItem[] =>
  items.map((i) => ({
    ...i,
    label: normalizeText(i.label, locale),
    children: i.children.map((c) => ({ ...c, label: normalizeText(c.label, locale) })),
  }));

async function done(
  deps: Deps,
  actor: Actor,
  verb: string,
  menu: { id: string; key: string; locale: string },
) {
  await recordAudit(deps, actor, {
    action: `menu.${verb}`,
    targetType: "menu",
    targetId: menu.id,
    meta: { key: menu.key, locale: menu.locale },
  });
  await emitSiteChanged(deps, "menu", actor);
}

export async function listMenus(deps: Deps, actor: Actor): Promise<Menu[]> {
  requirePermission(actor, "taxonomy:read");
  return listMenuRows(deps.db);
}

export async function createMenu(deps: Deps, actor: Actor, input: CreateMenuInput): Promise<Menu> {
  requireHumanPermission(actor, "taxonomy:create");
  await assertMayAddContent(deps);
  const menu: Menu = { id: deps.ids.newId(), ...input, items: normalizeMenuItems(input.items, input.locale) };
  await assertTargetsExist(deps, menuTargets(menu.items));
  if (!(await insertMenu(deps.db, menu, deps.clock.now()))) {
    throw new AppError("conflict", "This menu already exists for this language");
  }
  await done(deps, actor, "create", menu);
  return menu;
}

export async function updateMenu(
  deps: Deps,
  actor: Actor,
  id: string,
  input: UpdateMenuInput,
): Promise<Menu> {
  requireHumanPermission(actor, "taxonomy:edit");
  const before = await findMenu(deps.db, id);
  if (!before) throw new AppError("not_found", "Menu not found");
  const menu: Menu = { ...before, items: normalizeMenuItems(input.items, before.locale) };
  await assertTargetsExist(deps, menuTargets(menu.items));
  await updateMenuItems(deps.db, id, menu.items, deps.clock.now());
  await done(deps, actor, "update", menu);
  return menu;
}
