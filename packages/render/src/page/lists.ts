import {
  type LIST_WORDS,
  type List,
  type ListType,
  type Locale,
  listMainField,
  listWordsIn,
  type MenuTarget,
} from "@pagewell/schemas";
import { groupMarker, type Mark } from "./pick.js";

// A list in the words of one language, ready to draw. Sections get it by id from `RenderContext.lists`.

type WordsOf = { [T in ListType]: keyof (typeof LIST_WORDS)[T] }[ListType];
export type ShownEntry = {
  id: string;
  words: Partial<Record<WordsOf | "group", string>>;
  mediaId?: string;
  link?: { href: string; label?: string };
  email?: string;
  stars?: number;
};
export type ShownList = {
  type: ListType;
  name: string;
  text?: string;
  off: boolean;
  entries: ShownEntry[];
};

export type ShowOptions = {
  locale: Locale;
  defaultLocale: Locale;
  /** Undefined = the content is gone or not in this language: the entry gets no link. */
  hrefOf: (target: MenuTarget) => string | undefined;
  /** Pick mode: gives a text or a photo (by its id) its address. */
  pick?: { mark: Mark; photo: (id: string, address: string) => string };
};

/** Fields whose same words are one part: the group's heading, the diet filter. */
const GROUP_FIELDS = new Set(["group", "diet"]);

export function showList(id: string, list: List, o: ShowOptions): ShownList {
  const { pick } = o;
  const group = groupMarker();
  const marked = (words: Record<string, string>, address: string) =>
    Object.fromEntries(
      Object.entries(words).map(([field, word]) => {
        const at = `${address}.${field}`;
        if (!pick) return [field, word];
        return [field, GROUP_FIELDS.has(field) ? group(word, field, at) : pick.mark(word, at)];
      }),
    );
  const entry = (e: List["entries"][number]): ShownEntry => {
    const address = `list:${id}.i:${e.id}`;
    const { linkLabel, ...words } = listWordsIn(e.texts, listMainField(list.type), o);
    const href = e.target && o.hrefOf(e.target);
    return {
      id: e.id,
      words: marked(words, address),
      ...(e.mediaId && { mediaId: pick ? pick.photo(e.mediaId, `${address}.photo`) : e.mediaId }),
      ...(href && { link: { href, ...(linkLabel && { label: linkLabel }) } }),
      ...(e.email && { email: pick ? pick.mark(e.email, `${address}.email`) : e.email }),
      ...(e.stars && { stars: e.stars }),
    };
  };
  const { name = "", text } = marked(listWordsIn(list.texts, "name", o), `list:${id}`);
  const entries = list.entries.filter((e) => !e.hidden).map(entry);
  return { type: list.type, name, ...(text && { text }), off: list.off === true, entries };
}
