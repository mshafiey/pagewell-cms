import type { Locale } from "@pagewell/schemas";
import { fail } from "./context.js";
import type { InstalledPlugin } from "./installed.js";

// Placeholder ids by which a plugin's samples point at each other (ADR 0064): sample items get fresh
// ids at load, so the data names an item by its `ref` until then.

const PLACEHOLDER = /"0000000000TM(\d{14})"/g;
/** One plugin's numbers; the digits before them hold the plugin, so two plugins may both use 1. */
const NUMBER_DIGITS = 10;
const REF_MAX = 9999;

const placeholder = (n: number) => `0000000000TM${String(n).padStart(14, "0")}`;

/**
 * The placeholder id of the plugin's n-th named sample item (1 to 9999): give it to the item as `ref`
 * and use it wherever other sample data or a sample page's block holds an item id. It has the shape of
 * an id, so it passes the schemas; the sandbox swaps it for the item's real id.
 */
export function sampleItemRef(n: number): string {
  if (!Number.isInteger(n) || n < 1 || n > REF_MAX) throw new Error(`A sample item ref is 1 to ${REF_MAX}`);
  return placeholder(n);
}

const swap = <T>(value: T, by: (ref: string, n: number) => string): T =>
  JSON.parse(
    JSON.stringify(value).replace(
      PLACEHOLDER,
      (quoted, n: string) => `"${by(quoted.slice(1, -1), Number(n))}"`,
    ),
  ) as T;

/** The same samples with refs no other plugin's samples have: `position` is the plugin's place in the list. */
export const withPluginRefs = <T>(value: T, position: number): T =>
  swap(value, (_, n) => placeholder(position * 10 ** NUMBER_DIGITS + n));

/** The loaded id of a sample item in one language, by its `ref`. */
export type SampleItemIds = ReadonlyMap<string, Partial<Record<Locale, string>>>;

/** `value` with each ref swapped for the item's id in `locale`. */
export const withItemIds = <T>(value: T, ids: SampleItemIds, locale: Locale): T =>
  swap(value, (ref) => {
    const id = ids.get(ref)?.[locale];
    if (!id) throw new Error(`Sample item ref has no item: ${ref}`);
    return id;
  });

/** At start: refs are unique in the plugin, and each one its items and pages use belongs to an item. */
export function checkItemRefs(plugin: InstalledPlugin): void {
  const known = new Set<string>();
  for (const { ref } of plugin.samples.flatMap((s) => s.items)) {
    if (ref === undefined) continue;
    if (JSON.stringify(ref).replace(PLACEHOLDER, "") !== "")
      fail(plugin.id, `samples: make the ref ${ref} with sampleItemRef`);
    if (known.has(ref)) fail(plugin.id, `samples: the ref ${ref} is used twice`);
    known.add(ref);
  }
  swap([plugin.samples.map((s) => s.items), plugin.samplePages], (ref) => {
    if (!known.has(ref)) fail(plugin.id, `samples: no sample item has the ref ${ref}`);
    return ref;
  });
}
