import type { Category, Locale, MenuTarget, Page, Post } from "@pagewell/schemas";
import type { Api } from "../core/api";
import { listPages, type PageList } from "../pages/pages.api";
import type { PostList } from "../posts/posts.api";
import { categoryChoices } from "../posts/topic-names";

/** What a menu link can open, by its value in the list on the screen. */
export type LinkChoice = { value: string; name: string };
export type LinkChoices = { group: string; choices: LinkChoice[] }[];
export type Linkable = { pages: Page[]; posts: Post[]; categories: Category[] };

/** The most letters of a link's words, as `MENU_LABEL_MAX` in the schemas: importing it would add Zod to the admin. */
export const LABEL_MAX = 60;

/** The value of "Another address": the person types it. */
export const OTHER = "url";
const HOME = "home";

const homeOf = (locale: Locale) => `/${locale}/`;

export function choiceOf(target: MenuTarget, locale: Locale): string {
  if (target.kind !== "url") return `${target.kind}:${target.id}`;
  return target.href === homeOf(locale) ? HOME : OTHER;
}

export function targetOf(value: string, locale: Locale): MenuTarget {
  if (value === HOME) return { kind: "url", href: homeOf(locale) };
  const [kind, id] = value.split(":");
  if (id && (kind === "page" || kind === "post" || kind === "category")) return { kind, id };
  return { kind: "url", href: "" };
}

type Titled = { translations: readonly { locale: Locale; title: string }[] };

function titleIn({ translations }: Titled, locale: Locale): string {
  const own = translations.find((t) => t.locale === locale);
  return own?.title ?? `${translations[0]?.title ?? ""} (not in this language)`;
}

export function linkChoices({ pages, posts, categories }: Linkable, locale: Locale): LinkChoices {
  const content = (kind: "page" | "post", list: readonly (Page | Post)[]) =>
    list.map((c) => {
      const draft = c.status === "published" ? "" : " (not live yet)";
      return { value: `${kind}:${c.id}`, name: titleIn(c, locale) + draft };
    });
  const groups = [
    { group: "Pages", choices: [{ value: HOME, name: "Home page" }, ...content("page", pages)] },
    {
      group: "Categories",
      choices: categoryChoices(categories, locale).map((c) => ({ value: `category:${c.id}`, name: c.name })),
    },
    { group: "Newest posts", choices: content("post", posts) },
  ];
  return groups.filter((g) => g.choices.length > 0);
}

/** The words a new link starts with: the title of what it opens. */
export const nameOf = (
  { pages, posts, categories }: Linkable,
  target: MenuTarget,
  locale: Locale,
): string => {
  if (target.kind === "url") return "";
  if (target.kind === "category") {
    const names = categories.find((c) => c.id === target.id)?.translations;
    return names?.find((t) => t.locale === locale)?.name ?? "";
  }
  const list: readonly (Page | Post)[] = target.kind === "page" ? pages : posts;
  const found = list.find((c) => c.id === target.id)?.translations.find((t) => t.locale === locale);
  return found?.title.slice(0, LABEL_MAX) ?? "";
};

async function allPages(api: Api): Promise<Page[]> {
  const pages: Page[] = [];
  let next: string | null = null;
  do {
    const part: PageList = await listPages(api, next);
    pages.push(...part.items);
    next = part.nextCursor;
  } while (next);
  return pages;
}

export async function readLinkable(api: Api): Promise<Linkable> {
  const [pages, posts, categories] = await Promise.all([
    allPages(api),
    api.get<PostList>("posts?status=published&limit=50"),
    api.get<Category[]>("categories"),
  ]);
  return { pages, posts: posts.items, categories };
}
