import { asList, type Data, type DataField, isData, pathLabel, same } from "./data-fields";

// Two people changed the same data. The rule (ADR 0074): what only one side changed is kept, down to one
// input. Where both changed the same input, the form holds this person's and names the newer one.

/** An input both sides changed: where it is, and what the newer data has there. */
export type Clash = { path: string[]; theirs: unknown };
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
  const old = asList<Data>(before);
  if (isEntries(newer) && isEntries(mine) && inPlace(newer, old) && inPlace(mine, old))
    return mergeEntries(newer, old, mine, path);
  return { value: mine, both: [{ path, theirs: newer }] };
}

function mergeGroup(newer: Data, before: Data, mine: Data, path: string[]): Merged<Data> {
  const keys = [...new Set([...Object.keys(newer), ...Object.keys(mine)])];
  const merged = keys.map((key) => [key, merge(newer[key], before[key], mine[key], [...path, key])] as const);
  const kept = merged.flatMap(([key, { value }]) => (value === undefined ? [] : [[key, value] as const]));
  return { value: Object.fromEntries(kept), both: merged.flatMap(([, { both }]) => both) };
}

/** Whether every entry of `before` still has its place, so entries are only changed, or added at the end. */
const inPlace = (side: Data[], before: Data[]) =>
  side.length >= before.length &&
  !side.some(
    (entry, i) => !same(entry, before[i]) && before.some((b, j) => same(entry, b) && !same(side[j], b)),
  );

/** Entry by entry, then those the newer data added, then those this person added. */
function mergeEntries(newer: Data[], before: Data[], mine: Data[], path: string[]): Merged<Data[]> {
  const merged = before.map((b, i) => mergeGroup(newer[i] ?? {}, b, mine[i] ?? {}, [...path, String(i)]));
  const theirs = newer.slice(before.length);
  const added = mine.slice(before.length).filter((entry) => !theirs.some((t) => same(t, entry)));
  return {
    value: [...merged.map(({ value }) => value), ...theirs, ...added],
    both: merged.flatMap(({ both }) => both),
  };
}

/** "Card 2, Title: the newer one is “Our prices”." */
export function clashLine(fields: readonly DataField[], { path, theirs }: Clash): string {
  const field = fieldAt(fields, path);
  const words = field ? valueText(field, theirs) : "";
  // The marks keep words of the other direction from mixing with the sentence.
  return `${pathLabel(fields, path)}: ${words ? `the newer one is “\u2068${words}\u2069”` : "the newer one is empty"}.`;
}

function fieldAt(fields: readonly DataField[], [key, ...rest]: string[]): DataField | undefined {
  const field = fields.find((f) => f.key === key);
  if (rest.length === 0 || !field || !("fields" in field)) return field;
  return fieldAt(field.fields, field.kind === "entries" ? rest.slice(1) : rest);
}

type RichNode = { text?: string; content?: RichNode[] };
const richText = ({ text, content = [] }: RichNode): string => text ?? content.map(richText).join(" ");

/** A value in words, as short as the form allows. */
function valueText(field: DataField, value: unknown): string {
  switch (field.kind) {
    case "check":
      return value ? "on" : "off";
    case "photo":
      return value ? "another photo" : "";
    case "rich":
      return richText((value ?? {}) as RichNode);
    case "choice":
      return field.names?.[String(value)] ?? String(value ?? "");
    case "group":
      return groupText(field.fields, (value ?? {}) as Data);
    case "entries":
      return asList<Data>(value)
        .map((entry) => groupText(field.fields, entry))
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
