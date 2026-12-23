import { LIST_TYPES, type SitePreviewHtml } from "@pagewell/schemas";
import { ENTRY_FIELDS, LIST_LABELS } from "../lists/list-words";
import { BLOCK_FORMS, type BlockForm } from "../pages/block-forms";

// What a part of the page is and where it comes from, read from its address (`data-r`, see site-render/pick.ts).

/** Orange = on every page, blue = only on this page, green = comes from posts or lists. */
export type Reach = "site" | "page" | "content";

export interface PartInfo {
  name: string;
  reach: Reach;
  /** Where it comes from, and what a change does. */
  where: string;
  hint: string;
  /** The place where this content lives. */
  open?: { label: string; link: string; query?: Record<string, string> };
  isSection: boolean;
}

export type PreviewParts = Pick<SitePreviewHtml, "page" | "title" | "sections" | "lists">;
type Section = SitePreviewHtml["sections"][number];

export const FRONT_PAGE = "Front page";
/** The look of the whole website (31.13). */
export const SITE_LOOK = "Brand and theme";
export const SITE_ADDRESS = "site";
/** "Your website": pages, posts, content and checks (31.14). */
export const WEBSITE_ADDRESS = "website";
export const pageName = (p: PreviewParts) => p.title || FRONT_PAGE;

const TEXT_NAMES: Record<string, string> = {
  name: "Site name",
  slogan: "Slogan",
  address: "Address",
  phone: "Phone",
};
/** The same names as in the section picker of the approved design; other sections keep their own. */
const SECTION_NAMES: Record<string, string> = {
  hero: "Welcome",
  banner: "Welcome",
  header: "Top of the site",
  footer: "Bottom of the site",
  "latest-posts": "Post list",
  posts: "Post list",
  "text-image": "Text and photo",
  gallery: "Photos",
  contact: "Contact form",
};

const formOf = (type: string): BlockForm | undefined =>
  Object.hasOwn(BLOCK_FORMS, type) ? BLOCK_FORMS[type as keyof typeof BLOCK_FORMS] : undefined;

const listType = (type: string) => LIST_TYPES.find((t) => `list-${t}` === type);

export function sectionName(type: string): string {
  const list = listType(type);
  if (list) return LIST_LABELS[list].name;
  return SECTION_NAMES[type] ?? formOf(type)?.label ?? "Section";
}

const PHOTO = /^(mediaIds?|photo|photos|cover|logo)$/;
const EVERY_PAGE = "Shown on every page";
const ONCE = "Change it once and it changes everywhere.";

/** The name of a field of a page section: `data.items.2.title` → "Title", `data.items.2` → "Card". */
function blockField(type: string, path: string[]): string {
  const [, key = "", index, inner] = path;
  if (path.some((p) => PHOTO.test(p))) return "Photo";
  const form = formOf(type);
  const isEntry = index !== undefined && /^\d+$/.test(index);
  if (isEntry && inner === undefined) return form?.list?.label ?? "Entry";
  const fields = isEntry ? form?.list?.item : form?.fields;
  if (key === "heading") return type === "hero" ? "Main title" : "Section title";
  return fields?.find((f) => f.key === (isEntry ? inner : key))?.label ?? "Text";
}

/** Sections that fill themselves with posts. */
const showsPosts = (type: string) => type === "latest-posts";

function listOf(id: string, p: PreviewParts) {
  const list = p.lists.find((l) => l.id === id);
  const open = { label: "Open list", link: "/lists", query: { list: id } };
  return { list, open, label: `list “${list?.name ?? ""}”` };
}

function sectionPart(section: Section, path: string[], p: PreviewParts): PartInfo {
  const { type } = section;
  const isSection = path.length === 0;
  const name = isSection ? sectionName(type) : blockField(type, path);
  const here = `“${pageName(p)}”`;
  if (isSection && listType(type)) {
    const { list, open, label } = listOf(section.list ?? "", p);
    const hint = list ? `Shows your ${label}.` : "No list chosen yet.";
    return {
      name,
      reach: "page",
      where: `Shown here, only on ${here}`,
      hint,
      ...(list && { open }),
      isSection,
    };
  }
  if (isSection && showsPosts(type)) {
    const open = { label: "See posts", link: "/posts" };
    const hint = "New posts appear here by themselves.";
    return { name, reach: "page", where: `Shows posts, only on ${here}`, hint, open, isSection };
  }
  return { name, reach: "page", where: `Only on ${here}`, hint: "Other pages stay the same.", isSection };
}

function listPart(id: string, field: string, p: PreviewParts): PartInfo {
  const { list, open, label } = listOf(id, p);
  const key = field.split(".").pop() ?? "";
  const isEntry = field.startsWith("i:");
  let name = key === "name" ? "Name of the list" : "Text of the list";
  if (isEntry && list) {
    const { main, more } = ENTRY_FIELDS[list.type];
    const known = [...main, ...more].find((f) => f.key === key)?.label;
    name = !field.includes(".") ? LIST_LABELS[list.type].one : PHOTO.test(key) ? "Photo" : (known ?? "Text");
  }
  return {
    name,
    reach: "content",
    where: "Comes from your content",
    hint: `${label.charAt(0).toUpperCase()}${label.slice(1)}. A change shows everywhere it is used.`,
    open,
    isSection: false,
  };
}

function postPart(id: string, field: string): PartInfo {
  const names: Record<string, string> = { "": "Post", title: "Post title", cover: "Photo" };
  return {
    name: names[field] ?? "Post text",
    reach: "content",
    where: "Comes from your posts",
    hint: "A change shows everywhere this post is.",
    open: { label: "Open post", link: `/posts/${id}` },
    isSection: false,
  };
}

const sitePart = (name: string, hint = ONCE): PartInfo => ({
  name,
  reach: "site",
  where: EVERY_PAGE,
  hint,
  isSection: false,
});

/** What the chosen part is. Undefined for an address this page does not have. */
export function describePart(address: string, p: PreviewParts): PartInfo | undefined {
  const colon = address.indexOf(":");
  if (colon < 0) {
    const [kind, key = ""] = address.split(".");
    if (kind === "look") return sitePart("Opening hours", "They are the same on the whole website.");
    if (kind === "site") return sitePart(SITE_LOOK, "Colours, letters, corners and the theme of every page.");
    if (kind === "website")
      return sitePart("Your website", "Its pages, posts and content, and what to check.");
    if (kind !== "texts") return undefined;
    const open = { label: "Settings", link: "/settings" };
    return { ...sitePart(TEXT_NAMES[key] ?? "Text"), where: "From your site settings", open };
  }
  const kind = address.slice(0, colon);
  const [id = "", ...path] = address.slice(colon + 1).split(".");
  switch (kind) {
    case "s": {
      const section = p.sections.find((s) => s.id === id);
      return section && sectionPart(section, path, p);
    }
    case "list":
      return listPart(id, path.join("."), p);
    case "menu":
      return sitePart(
        "Menu link",
        id === "main" ? "Part of your main menu." : "Part of the menu at the bottom.",
      );
    case "post":
      return postPart(id, path.join("."));
    case "category":
      return {
        name: "Category name",
        reach: "content",
        where: "Comes from your categories",
        hint: "The new name shows everywhere this category is.",
        open: { label: "Categories", link: "/settings/categories" },
        isSection: false,
      };
    case "page":
      return {
        name: "Page title",
        reach: "page",
        where: `Only on “${pageName(p)}”`,
        hint: "Other pages stay the same.",
        isSection: false,
      };
    default:
      return undefined;
  }
}
