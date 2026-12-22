import { asList, type Data, type DataField, isData, pathLabel, same } from "./data-fields";

// Two people changed the same data. The rule (ADR 0074): what only one side changed is kept, down to one
// input, or one entry of a list. Where both changed the same, the form holds this person's and names the newer.

/** What both sides changed: where it is, what the newer data has there, and what this person has. */
export type Clash = { path: string[]; theirs: unknown; mine: unknown };
type Merged<T> = { value: T; both: Clash[] };

/** What to say above the `clashLine`s. */
export const BOTH_SIDES =
  " Both sides changed the parts below: the form has yours, and saving replaces the newer.";

const isRich = (value: Data) => value.type === "doc";
const isGroup = (value: unknown): value is Data => isData(value) && !isRich(value);
const isEntries = (value: unknown): value is Data[] => Array.isArray(value) && value.every(isGroup);

/** Newer data with everything this person changed since `before` on top. */
export function onTopOf(newer: Data, before: Data, mine: Data): { data: Data; both: Clash[] } {
  const { value, both } = mergeGroup(newer, before, mine, []);
  return { data: value, both };
}

function merge(newer: unknown, before: unknown, mine: unknown, path: string[]): Merged<unknown> {
  if (same(before, mine)) return { value: newer, both: [] };
  if (same(before, newer) || same(newer, mine)) return { value: mine, both: [] };
  if (isGroup(newer) && isGroup(mine)) return mergeGroup(newer, isGroup(before) ? before : {}, mine, path);
  const entries = isEntries(newer) && isEntries(mine) && mergeEntries(newer, asList<Data>(before), mine);
  return entries ? { value: entries, both: [] } : { value: mine, both: [{ path, theirs: newer, mine }] };
}

function mergeGroup(newer: Data, before: Data, mine: Data, path: string[]): Merged<Data> {
  const keys = [...new Set([...Object.keys(newer), ...Object.keys(mine)])];
  const merged = keys.map((key) => [key, merge(newer[key], before[key], mine[key], [...path, key])] as const);
  const kept = merged.flatMap(([key, { value }]) => (value === undefined ? [] : [[key, value] as const]));
  return { value: Object.fromEntries(kept), both: merged.flatMap(([, { both }]) => both) };
}

/**
 * Entry by entry, then those the newer data added, then those this person added. Null when both sides changed
 * the entry at one place: one may have moved another entry there, and words would land on the wrong one.
 */
function mergeEntries(newer: Data[], before: Data[], mine: Data[]): Data[] | null {
  const changed = (side: Data[], i: number) => !same(side[i], before[i]);
  if (before.some((_, i) => changed(newer, i) && changed(mine, i))) return null;
  const merged = before.map((_, i) => (changed(newer, i) ? newer : mine)[i]);
  const kept = merged.filter((entry) => entry !== undefined);
  const theirs = newer.slice(before.length);
  const added = mine.slice(before.length).filter((entry) => !theirs.some((t) => same(t, entry)));
  return [...kept, ...theirs, ...added];
}

/** "Cards: the newer one is “Our prices, From 5”." */
export function clashLine(fields: readonly DataField[], { path, theirs, mine }: Clash): string {
  return `${pathLabel(fields, path)}: the newer one ${newerText(fieldAt(fields, path), theirs, mine)}.`;
}

function newerText(field: DataField | undefined, theirs: unknown, mine: unknown): string {
  const words = field ? valueText(field, theirs) : "";
  if (!field || !words) return "is empty";
  if (field.kind === "photo") return "is another photo";
  if (words === valueText(field, mine))
    return "has the same words, but a photo, a link or the layout is different";
  // The marks keep words of the other direction from mixing with the sentence.
  return `is “\u2068${words}\u2069”`;
}

/** The input at a path. One entry of a list is a group. */
function fieldAt(fields: readonly DataField[], [key, ...rest]: string[]): DataField | undefined {
  const field = fields.find((f) => f.key === key);
  if (rest.length === 0 || !field || !("fields" in field)) return field;
  if (field.kind === "group") return fieldAt(field.fields, rest);
  if (rest.length > 1) return fieldAt(field.fields, rest.slice(1));
  return { key: field.key, label: field.one, kind: "group", fields: field.fields };
}

type RichNode = {
  type?: string;
  text?: string;
  attrs?: { title?: string; price?: string; mediaId?: string };
  content?: RichNode[];
};
const WITHOUT_WORDS: Record<string, string> = { embed: "a player", horizontalRule: "a line" };

/** The words of a rich text, with its photos, players and lines named. */
function richText({ type = "", text, attrs = {}, content = [] }: RichNode): string {
  if (text !== undefined) return text;
  const own = [attrs.title, attrs.price, attrs.mediaId && "a photo", WITHOUT_WORDS[type]];
  return ` ${[...own.filter(Boolean), content.map(richText).join("")].join(" ")} `;
}

/** A value in words, as short as the form allows. */
function valueText(field: DataField, value: unknown): string {
  switch (field.kind) {
    case "check":
      return value ? "on" : "off";
    case "photo":
      return value ? "a photo" : "";
    case "rich":
      return richText((value ?? {}) as RichNode)
        .replace(/\s+/g, " ")
        .trim();
    case "choice":
      return field.names?.[String(value)] ?? String(value ?? "");
    case "group":
      return groupText(field.fields, (value ?? {}) as Data);
    case "entries":
      return asList<Data>(value)
        .map((entry, i) => groupText(field.fields, entry) || `${field.one} ${i + 1}`)
        .join("; ");
    default:
      return Array.isArray(value) ? value.join(", ") : String(value ?? "");
  }
}

const groupText = (fields: readonly DataField[], value: Data) =>
  fields
    .filter((f) => value[f.key] !== undefined)
    .map((f) => valueText(f, value[f.key]))
    .filter(Boolean)
    .join(", ");
