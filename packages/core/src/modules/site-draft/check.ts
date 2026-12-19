import { normalizeText } from "@pagewell/i18n";
import { checkTheme } from "@pagewell/render";
import {
  CreatePageInputSchema,
  type List,
  type Locale,
  type Menu,
  type MenuTarget,
  parseSitePartKey,
  type Settings,
  SettingsSchema,
  SITE_PART_DATA,
} from "@pagewell/schemas";
import type { Actor } from "../../actor.js";
import type { Deps } from "../../deps.js";
import { AppError, type FieldErrors } from "../../errors.js";
import { assertMediaExist, mediaRefs, newRefs, pageMediaRefs } from "../media/media.refs.js";
import { assertTargetsExist, menuTargets, normalizeMenuItems } from "../menus/menus.service.js";
import { prepareTranslations } from "../pages/pages.prepare.js";
import { indexRows } from "../search/search.index.js";
import { assertSlugsFree } from "../slugs.js";
import { findDraftSlugUser } from "./draft.repo.js";
import { type LoadedPart, type PartData, textsOf } from "./parts.js";

// The checks of one changed part. They run with the change, never at Apply: all pages at once would use the
// whole CPU time of one request (ADR 0021).

/** `before` = the part as it was loaded. */
export type Edited = { before: LoadedPart; data: unknown };
export type Checked = { data: unknown; search: string | null };

type Issue = { path: PropertyKey[]; message: string };
type Schema<T> = {
  safeParse(value: unknown): { success: true; data: T } | { success: false; error: { issues: Issue[] } };
};

function parse<T>(schema: Schema<T>, value: unknown): T {
  const parsed = schema.safeParse(value);
  if (parsed.success) return parsed.data;
  const fields: FieldErrors = {};
  for (const issue of parsed.error.issues) {
    const path = issue.path.join(".") || "part";
    fields[path] = [...(fields[path] ?? []), issue.message];
  }
  throw new AppError("validation", "The changed part is not valid, see the list", fields);
}

export function checkTexts(settings: Settings, data: unknown) {
  return textsOf(parse(SettingsSchema, { ...settings, ...(data as object) }));
}

type Refs = ReturnType<typeof pageMediaRefs>;
const logoRefs = (look: PartData["look"] | null): Refs =>
  look?.look.logo ? [{ path: "look.logo", id: look.look.logo }] : [];

type Context = { deps: Deps; actor: Actor; settings: Settings; refs: Refs };

async function checkPage({ deps, actor, refs }: Context, { before, data }: Edited, id: string) {
  const input = parse(CreatePageInputSchema, data);
  const translations = prepareTranslations(input.translations, actor.type === "ai");
  const old = (before.data as PartData["page"] | null)?.translations ?? [];
  const moved = translations.filter((t) => !old.some((o) => o.locale === t.locale && o.slug === t.slug));
  if (moved.length > 0) {
    await assertSlugsFree(deps.db, moved, { type: "page", id });
    const user = await findDraftSlugUser(deps.db, moved, before.key);
    if (user) {
      throw new AppError(
        "conflict",
        `Another changed page uses the address "${user.slug}". Pick another one.`,
      );
    }
  }
  refs.push(...newRefs(pageMediaRefs(translations), pageMediaRefs(old)));
  // A page in the preview is a live page after Apply, so it gets its search rows now.
  const live = { status: "published", trashedAt: null, translations } as Parameters<typeof indexRows>[0];
  return { data: { translations }, search: JSON.stringify(indexRows(live)) };
}

/** A new logo must be a photo of the library. */
function checkLook({ refs }: Context, { before, data }: Edited) {
  const look = parse(SITE_PART_DATA.look, data);
  refs.push(...newRefs(logoRefs(look), logoRefs(before.data as PartData["look"] | null)));
  return look;
}

async function checkMenu({ deps }: Context, data: unknown, newPages: string[]): Promise<Menu> {
  const menu = parse(SITE_PART_DATA.menu, data);
  const items = normalizeMenuItems(menu.items, menu.locale);
  await assertTargetsExist(deps, menuTargets(items), "A menu link", idsOf(newPages));
  return { ...menu, items };
}

/** Ids of pages that exist only in the preview, so a link may lead to them. */
const idsOf = (pageKeys: string[]) => new Set(pageKeys.map((key) => key.slice("page:".length)));

/** Every word by the rules of its language, like page and menu texts. */
function normalizeList(list: List): List {
  const normal = <T extends { locale: Locale }>(texts: T[]): T[] =>
    texts.map((t) => {
      const words = Object.entries(t).map(([field, word]) =>
        field === "locale" || typeof word !== "string"
          ? [field, word]
          : [field, normalizeText(word, t.locale)],
      );
      return Object.fromEntries(words) as T;
    });
  const entries = list.entries.map((e) => ({ ...e, texts: normal<(typeof e.texts)[number]>(e.texts) }));
  return { ...list, texts: normal(list.texts), entries } as List;
}

async function checkList(
  { deps, refs }: Context,
  { before, data }: Edited,
  newPages: string[],
): Promise<List> {
  const list = normalizeList(parse(SITE_PART_DATA.list, data));
  const old = (before.data as List | null)?.entries ?? [];
  const targetOf = (entries: List["entries"]) =>
    entries.flatMap(({ target }): MenuTarget[] => (target ? [target] : []));
  const known = new Set(targetOf(old).map((t) => JSON.stringify(t)));
  const links = targetOf(list.entries).filter((t) => !known.has(JSON.stringify(t)));
  await assertTargetsExist(deps, links, "An entry", idsOf(newPages));
  refs.push(...newRefs(mediaRefs(list.entries, "entries"), mediaRefs(old, "entries")));
  return list;
}

/** A theme with an error  is refused; notes are for the owner and the AI (`check_theme`). */
export function checkThemePart(data: unknown) {
  const theme = parse(SITE_PART_DATA.theme, data);
  const errors = checkTheme(theme.files).filter((i) => i.level === "error");
  if (errors.length === 0) return theme;
  const fields: FieldErrors = {};
  for (const e of errors) {
    const message = e.at === undefined ? e.message : `${e.message} (at character ${e.at})`;
    fields[`files.${e.file}`] = [...(fields[`files.${e.file}`] ?? []), message];
  }
  throw new AppError("validation", "The theme is not valid, see the list", fields);
}

async function checkPart(ctx: Context, edited: Edited, newPages: string[]): Promise<Checked> {
  const { before, data } = edited;
  if (data === null) return { data, search: null };
  const part = parseSitePartKey(before.key);
  switch (part?.kind) {
    case "page":
      return checkPage(ctx, edited, part.id);
    case "menu":
      return { data: await checkMenu(ctx, data, newPages), search: null };
    case "list":
      return { data: await checkList(ctx, edited, newPages), search: null };
    case "texts":
      return { data: checkTexts(ctx.settings, data), search: null };
    case "theme":
      return { data: checkThemePart(data), search: null };
    default:
      return { data: checkLook(ctx, edited), search: null };
  }
}

/** Every changed part checked, or the first problem. The photos of all parts are looked up together. */
export async function checkParts(
  deps: Deps,
  actor: Actor,
  settings: Settings,
  parts: Edited[],
  /** Keys of the pages that were added in the preview by earlier calls. */
  addedPages: string[],
): Promise<Checked[]> {
  const ctx: Context = { deps, actor, settings, refs: [] };
  const isNewPage = (p: Edited) => p.before.key.startsWith("page:") && p.before.data === null;
  const newPages = [...addedPages, ...parts.filter(isNewPage).map((p) => p.before.key)];
  const out: Checked[] = [];
  for (const part of parts) out.push(await checkPart(ctx, part, newPages));
  assertNoDoubleSlugs(parts, out);
  await assertMediaExist(deps.db, actor, ctx.refs);
  return out;
}

/** Two pages of the same call with one address. */
function assertNoDoubleSlugs(parts: Edited[], checked: Checked[]) {
  const pages = checked.filter((c, i) => c.data !== null && parts[i]?.before.key.startsWith("page:"));
  const slugs = pages.flatMap((c) =>
    (c.data as PartData["page"]).translations.map((t) => `${t.locale}/${t.slug}`),
  );
  const double = slugs.find((s, i) => slugs.indexOf(s) !== i);
  if (double) throw new AppError("conflict", `Two pages use the same address "${double}"`);
}
