/**
 * One input of a form made from data: `text` (one line), `area` (several lines), `lines` (a list of short
 * texts, one per line) or `entries` (a list of objects, each drawn with its own `fields`; `one` names one).
 */
export type DataField = { key: string; label: string } & (
  | { kind: "text" | "area"; max: number }
  | { kind: "lines" }
  | { kind: "entries"; one: string; fields: readonly DataField[] }
);

/** What a form holds: the saved data, plus what is being typed (empty texts and lines stay until `clean`). */
export type Data = Record<string, unknown>;

export const asList = <T>(value: unknown): T[] => (Array.isArray(value) ? (value as T[]) : []);

const isData = (value: unknown): value is Data =>
  typeof value === "object" && value !== null && !Array.isArray(value);

function cleanValue(value: unknown): unknown {
  if (typeof value === "string") return value.trim() || undefined;
  if (Array.isArray(value)) {
    const kept = value.map(cleanValue).filter((v) => v !== undefined);
    return kept.length > 0 ? kept : undefined;
  }
  if (!isData(value)) return value;
  const data = clean(value);
  return Object.keys(data).length > 0 ? data : undefined;
}

/** The data to save: without empty texts, lines and entries. */
export function clean(data: Data): Data {
  const kept = Object.entries(data).map(([key, value]) => [key, cleanValue(value)] as const);
  return Object.fromEntries(kept.filter(([, value]) => value !== undefined));
}

/** Whether two values save the same. */
export const same = (a: unknown, b: unknown): boolean =>
  JSON.stringify(cleanValue(a)) === JSON.stringify(cleanValue(b));

/** The keys whose value differs between two states of a form. */
export const changedKeys = (before: Data, after: Data): string[] =>
  [...new Set([...Object.keys(before), ...Object.keys(after)])].filter((k) => !same(before[k], after[k]));

/**
 * Newer data with the parts this person changed on top, so no typed word is lost. `both`: the parts the
 * newer data changed in another way; the result holds this person's.
 */
export function onTopOf(newer: Data, before: Data, mine: Data): { data: Data; both: string[] } {
  const keys = changedKeys(before, mine);
  const theirs = changedKeys(before, newer);
  const data = { ...newer, ...Object.fromEntries(keys.map((key) => [key, mine[key]])) };
  return { data, both: keys.filter((key) => theirs.includes(key) && !same(newer[key], mine[key])) };
}

/** Where a server problem is, in the words of the form: `offers.1.name` is "Offer 2, Name". */
export function pathLabel(fields: readonly DataField[], [key, index, ...rest]: string[]): string {
  const field = fields.find((f) => f.key === key);
  if (!field) return "";
  if (index === undefined) return field.label;
  const place = Number(index) + 1;
  if (field.kind !== "entries") return `${field.label}, line ${place}`;
  return [`${field.one} ${place}`, pathLabel(field.fields, rest)].filter(Boolean).join(", ");
}
