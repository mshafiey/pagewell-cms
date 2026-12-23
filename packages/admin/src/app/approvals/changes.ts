import type {
  ApprovalItem,
  Category,
  Locale,
  MenuItem,
  Page,
  Post,
  Proposal,
  ReviewChange,
  ReviewChanges,
} from "@pagewell/schemas";
import type { Api } from "../core/api";
import { categoryChoices } from "../posts/topic-names";

/** What an item changes; `updatedAt` is the version these lines show. */
export type Changes = Pick<ReviewChanges, "languages" | "other" | "updatedAt" | "changedAt" | "old">;
type Data<K extends string> = Extract<Proposal["data"], Record<K, unknown>>;
type MenuData = Data<"items">;
type TermData = Data<"translations">;

/** Reads what changes: the server compares posts and pages, the list itself holds menus, categories and tags. */
export async function readChanges(api: Api, item: ApprovalItem): Promise<Changes> {
  const id = encodeURIComponent(item.id ?? "");
  const { proposal } = item;
  if (!proposal) return api.get<Changes>(`approvals/${item.type}/${id}/changes`);
  const { data } = proposal;
  const rest = { updatedAt: proposal.updatedAt, old: item.old === true, other: [] };
  if ("menuId" in data) {
    const names = await linkNames(api, [...data.before, ...data.items], data.locale);
    return { ...rest, languages: [{ locale: data.locale, changes: [menuChange(data, names)] }] };
  }
  if ("translations" in data) {
    const categories = "parentId" in data && data.parentId ? await api.get<Category[]>("categories") : [];
    return { ...rest, languages: termChanges(data, categories) };
  }
  return api.get<Changes>(`proposals/${id}/changes`);
}

type Link = Pick<MenuItem, "label" | "target">;
const flat = (items: readonly MenuItem[]): Link[] => items.flatMap((i) => [i, ...i.children]);

/** The titles of what a menu links to, in the language of the menu, by id: a link that moved to another page must not look the same. */
async function linkNames(api: Api, items: readonly MenuItem[], locale: Locale): Promise<Map<string, string>> {
  const kinds = new Map(flat(items).flatMap(({ target: t }) => (t.kind === "url" ? [] : [[t.id, t.kind]])));
  const categories = [...kinds.values()].includes("category") ? await api.get<Category[]>("categories") : [];
  const names = new Map(categoryChoices(categories, locale).map((c) => [c.id, c.name]));
  const entries = [...kinds].filter(([, kind]) => kind !== "category");
  await Promise.all(
    entries.map(async ([id, kind]) => {
      // One that is gone keeps its id in the line.
      const found = await api.get<Post | Page>(`${kind}s/${encodeURIComponent(id)}`).catch(() => null);
      const inMenu = found?.translations.find((t) => t.locale === locale) ?? found?.translations[0];
      // Two pages can have one title, so the address is there too.
      if (inMenu) names.set(id, `${inMenu.title} (${inMenu.slug})`);
    }),
  );
  return names;
}

export function menuChange(
  data: Pick<MenuData, "before" | "items">,
  names: ReadonlyMap<string, string>,
): ReviewChange {
  const line = ({ label, target: t }: Link) =>
    `${label} → ${t.kind === "url" ? t.href : `${t.kind}: ${names.get(t.id) ?? t.id}`}`;
  const lines = (items: readonly MenuItem[]) =>
    items.flatMap((i) => [line(i), ...i.children.map((c) => `– ${line(c)}`)]);
  return { label: "Links", kind: "changed", before: lines(data.before), after: lines(data.items) };
}

/** Everything a new category or tag holds, per language. */
export function termChanges(data: TermData, categories: readonly Category[]): Changes["languages"] {
  const look = "parentId" in data ? data : undefined;
  return data.translations.map((t) => {
    const parent = categoryChoices(categories, t.locale).find((c) => c.id === look?.parentId);
    const parts = {
      Name: t.name,
      Address: t.slug,
      Description: t.description,
      Inside: look?.parentId && (parent?.name ?? look.parentId),
      Icon: look && "icon" in look ? look.icon : null,
      Color: look && "color" in look ? look.color : null,
    };
    const changes = Object.entries(parts).flatMap(([label, value]) =>
      value ? [{ label, kind: "new" as const, before: [], after: [value] }] : [],
    );
    return { locale: t.locale, changes };
  });
}
