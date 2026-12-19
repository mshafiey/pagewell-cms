import type {
  Category,
  CreateCategoryInput,
  CreateTagInput,
  Tag,
  UpdateCategoryInput,
  UpdateTagInput,
} from "@pagewell/schemas";
import type { Actor } from "../../actor.js";
import type { Deps } from "../../deps.js";
import { AppError } from "../../errors.js";
import { requirePermission } from "../../permissions/permissions.js";
import { insertAuditRow } from "../audit/audit.repo.js";
import { auditRow } from "../audit/audit.service.js";
import { assertMayAddContent } from "../content-guard.js";
import { emitSiteChanged, requireHumanPermission } from "../site-changed.js";
import {
  categorySlugTaken,
  deleteCategory,
  deleteTag,
  findTag,
  insertCategory,
  insertTag,
  listCategories,
  listTags,
  replaceCategory,
  replaceTag,
  tagSlugTaken,
} from "./taxonomy.repo.js";
import { checkParent, normalizeTerms } from "./taxonomy.rules.js";

// Categories, tags, menus and redirects go live at once, so only people change them (ADR 0007).
const MAX_TAGS = 1000;
const slugClash = () => new AppError("conflict", "This slug is already used for this language");
/** A parallel request can pass the slug pre-check; the unique index then refuses it: still a 409. */
async function writing(write: Promise<void>): Promise<void> {
  try {
    await write;
  } catch (err) {
    if (String(err instanceof Error ? err.message + String(err.cause ?? "") : err).includes("UNIQUE"))
      throw slugClash();
    throw err;
  }
}

const terms = <T extends Category["translations"]>(t: unknown[]) => normalizeTerms(t as T) as T;

const audit = (deps: Deps, actor: Actor, type: "category" | "tag", verb: string, id: string) =>
  insertAuditRow(
    deps.db,
    auditRow(deps, actor, { action: `${type}.${verb}`, targetType: type, targetId: id }),
  );

export async function listCategoryTree(deps: Deps, actor: Actor): Promise<Category[]> {
  requirePermission(actor, "taxonomy:read");
  return listCategories(deps.db);
}

export async function createCategory(
  deps: Deps,
  actor: Actor,
  input: CreateCategoryInput,
): Promise<Category> {
  requireHumanPermission(actor, "taxonomy:create");
  await assertMayAddContent(deps);
  const category: Category = {
    id: deps.ids.newId(),
    parentId: input.parentId ?? null,
    icon: input.icon ?? null,
    color: input.color ?? null,
    translations: terms(input.translations),
  };
  const message = checkParent(await listCategories(deps.db), null, category.parentId);
  if (message) throw new AppError("conflict", message);
  if (await categorySlugTaken(deps.db, category.translations)) throw slugClash();
  await writing(insertCategory(deps.db, category, audit(deps, actor, "category", "create", category.id)));
  await emitSiteChanged(deps, "taxonomy", actor);
  return category;
}

export async function updateCategory(
  deps: Deps,
  actor: Actor,
  id: string,
  input: UpdateCategoryInput,
): Promise<Category> {
  requireHumanPermission(actor, "taxonomy:edit");
  const all = await listCategories(deps.db);
  const before = all.find((c) => c.id === id);
  if (!before) throw new AppError("not_found", "Category not found");
  const next: Category = {
    id,
    parentId: input.parentId === undefined ? before.parentId : input.parentId,
    icon: input.icon === undefined ? before.icon : input.icon,
    color: input.color === undefined ? before.color : input.color,
    translations: input.translations ? terms(input.translations) : before.translations,
  };
  if (next.parentId !== before.parentId) {
    const message = checkParent(all, id, next.parentId);
    if (message) throw new AppError("conflict", message);
  }
  if (input.translations && (await categorySlugTaken(deps.db, next.translations, id))) throw slugClash();
  await writing(replaceCategory(deps.db, next, audit(deps, actor, "category", "update", id)));
  await emitSiteChanged(deps, "taxonomy", actor);
  return next;
}

/** Posts in the category become uncategorized. A category with children must be emptied first. */
export async function removeCategory(deps: Deps, actor: Actor, id: string): Promise<void> {
  requireHumanPermission(actor, "taxonomy:delete");
  const all = await listCategories(deps.db);
  if (!all.some((c) => c.id === id)) throw new AppError("not_found", "Category not found");
  if (all.some((c) => c.parentId === id)) {
    throw new AppError("conflict", "Delete or move the subcategories first");
  }
  await deleteCategory(deps.db, id, audit(deps, actor, "category", "delete", id));
  await emitSiteChanged(deps, "taxonomy", actor);
}

export async function listTagList(deps: Deps, actor: Actor): Promise<Tag[]> {
  requirePermission(actor, "taxonomy:read");
  return listTags(deps.db);
}

export async function createTag(deps: Deps, actor: Actor, input: CreateTagInput): Promise<Tag> {
  requireHumanPermission(actor, "taxonomy:create");
  await assertMayAddContent(deps);
  if ((await listTags(deps.db)).length >= MAX_TAGS)
    throw new AppError("conflict", "Too many tags, delete some first");
  const tag: Tag = { id: deps.ids.newId(), translations: terms(input.translations) };
  if (await tagSlugTaken(deps.db, tag.translations)) throw slugClash();
  await writing(insertTag(deps.db, tag, audit(deps, actor, "tag", "create", tag.id)));
  await emitSiteChanged(deps, "taxonomy", actor);
  return tag;
}

export async function updateTag(deps: Deps, actor: Actor, id: string, input: UpdateTagInput): Promise<Tag> {
  requireHumanPermission(actor, "taxonomy:edit");
  const before = await findTag(deps.db, id);
  if (!before) throw new AppError("not_found", "Tag not found");
  if (!input.translations) return before;
  const next: Tag = { id, translations: terms(input.translations) };
  if (await tagSlugTaken(deps.db, next.translations, id)) throw slugClash();
  await writing(replaceTag(deps.db, next, audit(deps, actor, "tag", "update", id)));
  await emitSiteChanged(deps, "taxonomy", actor);
  return next;
}

export async function removeTag(deps: Deps, actor: Actor, id: string): Promise<void> {
  requireHumanPermission(actor, "taxonomy:delete");
  if (!(await findTag(deps.db, id))) throw new AppError("not_found", "Tag not found");
  await deleteTag(deps.db, id, audit(deps, actor, "tag", "delete", id));
  await emitSiteChanged(deps, "taxonomy", actor);
}
