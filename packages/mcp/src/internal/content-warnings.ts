import {
  type Actor,
  type Deps,
  getMedia,
  getSettings,
  listCategoryTree,
  pluginBaseMessage,
  pluginPageOf,
} from "@pagewell/core";
import { type LimitedField, TEXT_LIMITS } from "@pagewell/knowledge";
import type { Block, Page, Post } from "@pagewell/schemas";

// Things a person would fix before publishing. The draft is saved; the AI sees them in the answer.
// A warning never turns the answer into an error: every read here fails soft.

type Texts = { locale: string } & Partial<Record<LimitedField, string | undefined>>;
/** Letters as a person counts them (an emoji is one). */
const lengthOf = (text: string | undefined) => [...(text?.trim() ?? "")].length;

/** The schema refuses a longer `seoTitle` or `seoDescription`, so only these two can be over. */
const WARNED: LimitedField[] = ["title", "summary"];

/** One warning per field and language that is over its limit: the field, the count and the limit. */
const tooLong = (item: { translations: Texts[] }) =>
  item.translations.flatMap((t) =>
    WARNED.filter((field) => lengthOf(t[field]) > TEXT_LIMITS[field]).map(
      (field) =>
        `${t.locale}: \`${field}\` has ${lengthOf(t[field])} characters; the limit is ${TEXT_LIMITS[field]}`,
    ),
  );

/** Site languages the item has no translation in. */
const missingLanguages = (item: Post | Page, siteLocales: readonly string[]) =>
  siteLocales
    .filter((l) => !item.translations.some((t) => t.locale === l))
    .map((l) => `no ${l} translation yet`);

const siteLocales = async (deps: Deps) => (await getSettings(deps)).settings.locales;

const MIN_WESTERN_YEAR = 1900;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** `date` values in blocks with a year before 1900: a year of another calendar, or a typo, passes the schema. */
function oldDates(node: unknown, out: string[] = [], key?: string): string[] {
  if (typeof node === "string") {
    if (key === "date" && DATE.test(node) && Number(node.slice(0, 4)) < MIN_WESTERN_YEAR) out.push(node);
  } else if (Array.isArray(node)) {
    for (const item of node) oldDates(item, out, key);
  } else if (node && typeof node === "object") {
    for (const [k, v] of Object.entries(node)) oldDates(v, out, k);
  }
  return out;
}

const oldDateWarning = (date: string) =>
  `${date} is a very old date: is it right? (dates are YYYY-MM-DD in the Western (Gregorian) calendar)`;

/** Category ids that page blocks name, with the language and the block id. */
function blockCategories(page: Page) {
  return page.translations.flatMap((t) =>
    t.blocks.flatMap((envelope) => {
      const b = envelope as Block; // the saved page passed the block check
      const id = b.type === "latest-posts" ? b.data.categoryId : undefined;
      return id ? [{ locale: t.locale, block: b.id, id }] : [];
    }),
  );
}

/** One category read, only when a block names a category. */
async function missingCategories(deps: Deps, actor: Actor, page: Page): Promise<string[]> {
  const used = blockCategories(page);
  if (used.length === 0) return [];
  const all = await listCategoryTree(deps, actor).catch(() => null);
  if (!all) return [];
  const known = new Set(all.map((c) => c.id));
  return used
    .filter((u) => !known.has(u.id))
    .map(
      (u) =>
        `${u.locale}: there is no category with id ${u.id} (block ${u.block}): use an id from list_categories`,
    );
}

/** What a person would fix in one page translation. */
function translationWarnings(t: Page["translations"][number]): string[] {
  const out = [...new Set(oldDates(t.blocks))].map((date) => `${t.locale}: ${oldDateWarning(date)}`);
  if (t.blocks.length === 0) out.push(`${t.locale}: the page has no blocks (it would be empty)`);
  if (!t.seoTitle?.trim()) {
    out.push(`${t.locale}: no \`seoTitle\` (the Google title, ≤ ${TEXT_LIMITS.seoTitle} characters)`);
  }
  if (!t.seoDescription?.trim()) {
    const max = TEXT_LIMITS.seoDescription;
    out.push(
      `${t.locale}: no \`seoDescription\` (the Google description, one or two sentences, ≤ ${max} characters)`,
    );
  }
  return out;
}

/** A slug that an app's pages took after it was saved (a plugin installed later): the save is not refused. */
const appAddresses = (item: { translations: { locale: string; slug: string }[] }) =>
  item.translations.flatMap((t) => {
    const label = pluginPageOf(t.slug);
    return label ? [`${t.locale}: ${pluginBaseMessage(t.slug, label)}`] : [];
  });

/** What a person would fix on a page before it goes live. */
export async function pageWarnings(deps: Deps, actor: Actor, page: Page): Promise<string[]> {
  return [
    ...tooLong(page),
    ...appAddresses(page),
    ...missingLanguages(page, await siteLocales(deps)),
    ...(await missingCategories(deps, actor, page)),
    ...page.translations.flatMap(translationWarnings),
  ];
}

/** What a person would fix on a post; one media read only when the post has a cover. */
export async function postWarnings(deps: Deps, actor: Actor, post: Post): Promise<string[]> {
  const out = [...tooLong(post), ...appAddresses(post), ...missingLanguages(post, await siteLocales(deps))];
  for (const t of post.translations) {
    if (!t.summary?.trim()) {
      out.push(`${t.locale}: no \`summary\` (one or two sentences, ≤ ${TEXT_LIMITS.summary} characters)`);
    }
  }
  if (!post.coverMediaId) return out;
  const cover = await getMedia(deps, actor, post.coverMediaId).catch(() => null);
  if (!cover) return [...out, "the cover photo was deleted or cannot be read; pick another (list_media)"];
  for (const t of post.translations) {
    if (!cover.alt.some((a) => a.locale === t.locale && a.alt.trim())) {
      out.push(`${t.locale}: the cover photo has no alt text (say what is in it)`);
    }
  }
  return out;
}
