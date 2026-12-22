import type { Locale } from "@pagewell/schemas";
import { fail } from "./context.js";
import type { InstalledPlugin } from "./installed.js";

// Placeholder ids by which a plugin's samples point at its sample items (ADR 0064) and sample photos
// (ADR 0066): both get fresh ids at load, so the data names them by a `ref` until then.

const PLACEHOLDER = /"0000000000(TM|PH)(\d{14})"/g;
type Kind = "TM" | "PH";
/** One plugin's numbers; the digits before them hold the plugin, so two plugins may both use 1. */
const NUMBER_DIGITS = 10;
const REF_MAX = 9999;

const placeholder = (kind: Kind, n: number) => `0000000000${kind}${String(n).padStart(14, "0")}`;

function ref(kind: Kind, what: string, n: number): string {
  if (!Number.isInteger(n) || n < 1 || n > REF_MAX)
    throw new Error(`A sample ${what} ref is 1 to ${REF_MAX}`);
  return placeholder(kind, n);
}

/**
 * The placeholder id of the plugin's n-th named sample item (1 to 9999): give it to the item as `ref`
 * and use it wherever other sample data or a sample page's block holds an item id. It has the shape of
 * an id, so it passes the schemas; the sandbox swaps it for the item's real id.
 */
export const sampleItemRef = (n: number): string => ref("TM", "item", n);

/** The same for the plugin's n-th sample photo: it stands wherever sample data holds a media id. */
export const samplePhotoRef = (n: number): string => ref("PH", "photo", n);

const swap = <T>(value: T, by: (ref: string, kind: Kind, n: number) => string): T =>
  JSON.parse(
    JSON.stringify(value).replace(
      PLACEHOLDER,
      (quoted, kind: Kind, n: string) => `"${by(quoted.slice(1, -1), kind, Number(n))}"`,
    ),
  ) as T;

/**
 * The same samples with refs no other plugin's samples have: `position` is the plugin's place in the
 * list. Counted from 1, because core's own sample photos use the numbers without a plugin.
 */
export const withPluginRefs = <T>(value: T, position: number): T =>
  swap(value, (_, kind, n) => placeholder(kind, (position + 1) * 10 ** NUMBER_DIGITS + n));

/** The loaded id of a sample item in one language, by its `ref`. */
export type SampleItemIds = ReadonlyMap<string, Partial<Record<Locale, string>>>;

/** `value` with each item ref swapped for the item's id in `locale`. */
export const withItemIds = <T>(value: T, ids: SampleItemIds, locale: Locale): T =>
  swap(value, (ref, kind) => {
    if (kind !== "TM") return ref;
    const id = ids.get(ref)?.[locale];
    if (!id) throw new Error(`Sample item ref has no item: ${ref}`);
    return id;
  });

/** `value` with each photo ref swapped for the photo's media id. */
export const withPhotoIds = <T>(value: T, ids: ReadonlyMap<string, string>): T =>
  swap(value, (ref, kind) => {
    if (kind !== "PH") return ref;
    const id = ids.get(ref);
    if (!id) throw new Error(`Sample photo ref has no photo: ${ref}`);
    return id;
  });

/** The refs a list gives out: each made by its function (`maker`) and used once. */
function givenRefs(plugin: InstalledPlugin, kind: Kind, maker: string, refs: (string | undefined)[]) {
  const known = new Set<string>();
  for (const ref of refs) {
    if (ref === undefined) continue;
    if (!new RegExp(`^0000000000${kind}\\d{14}$`).test(ref))
      fail(plugin.id, `samples: make the ref ${ref} with ${maker}`);
    if (known.has(ref)) fail(plugin.id, `samples: the ref ${ref} is used twice`);
    known.add(ref);
  }
  return known;
}

/** At start: refs are unique in the plugin, and each one its samples use belongs to an item or a photo. */
export function checkSampleRefs(plugin: InstalledPlugin): void {
  const items = plugin.samples.flatMap((s) => s.items);
  const known = {
    TM: givenRefs(
      plugin,
      "TM",
      "sampleItemRef",
      items.map((i) => i.ref),
    ),
    PH: givenRefs(
      plugin,
      "PH",
      "samplePhotoRef",
      plugin.samplePhotos.map((p) => p.ref),
    ),
  };
  for (const { key, cover } of plugin.samplePosts)
    if (cover !== undefined && !known.PH.has(cover))
      fail(plugin.id, `sample post ${key}: no sample photo has the ref ${cover}`);
  swap([items, plugin.samplePages], (ref, kind) => {
    if (!known[kind].has(ref))
      fail(plugin.id, `samples: no sample ${kind === "TM" ? "item" : "photo"} has the ref ${ref}`);
    return ref;
  });
}
