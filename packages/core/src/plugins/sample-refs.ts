import type { Locale } from "@pagewell/schemas";
import { fail } from "./context.js";
import type { InstalledPlugin } from "./installed.js";

// Placeholder ids by which a plugin's samples point at its sample items (ADR 0064), sample photos
// (ADR 0066) and sample categories (ADR 0099): all get fresh ids at load, so the data names them by a `ref` until then.

const PLACEHOLDER = /"0000000000(TM|PH|CT)(\d{14})"/g;
type Kind = "TM" | "PH" | "CT";
const MAKER = { TM: "sampleItemRef", PH: "samplePhotoRef", CT: "sampleCategoryRef" };
/** One plugin's numbers; the digits before them hold the plugin, so two plugins may both use 1. */
const NUMBER_DIGITS = 10;
const REF_MAX = 9999;

const placeholder = (kind: Kind, n: number) => `0000000000${kind}${String(n).padStart(14, "0")}`;

function ref(kind: Kind, n: number): string {
  if (!Number.isInteger(n) || n < 1 || n > REF_MAX) throw new Error(`A sample ref is 1 to ${REF_MAX}`);
  return placeholder(kind, n);
}

/**
 * The placeholder id of the plugin's n-th named sample item (1 to 9999): give it to the item as `ref`
 * and use it wherever other sample data or a sample page's block holds an item id. It passes
 * the schemas; the sandbox swaps it for the real id.
 */
export const sampleItemRef = (n: number): string => ref("TM", n);

/** The same for the plugin's n-th sample photo: it stands wherever sample data holds a media id. */
export const samplePhotoRef = (n: number): string => ref("PH", n);

/** The same for the plugin's n-th sample category: a sample post's `category`, or a block's category id. */
export const sampleCategoryRef = (n: number): string => ref("CT", n);

const swap = <T>(value: T, by: (ref: string, kind: Kind, n: number) => string): T =>
  JSON.parse(
    JSON.stringify(value).replace(
      PLACEHOLDER,
      (quoted, kind: Kind, n: string) => `"${by(quoted.slice(1, -1), kind, Number(n))}"`,
    ),
  ) as T;

/**
 * The same samples with refs no other plugin has: `position` is the plugin's place in the list. Core's
 * own photo refs have no plugin digits, so these start at 1.
 */
export const withPluginRefs = <T>(value: T, position: number): T =>
  swap(value, (_, kind, n) => placeholder(kind, (position + 1) * 10 ** NUMBER_DIGITS + n));

/** The loaded id of a sample item in one language, by its `ref`. */
export type SampleItemIds = ReadonlyMap<string, Partial<Record<Locale, string>>>;

/** The loaded ids: sample items by language, and sample photos (core's and the plugins') as media ids. */
export type SampleIds = { itemIds: SampleItemIds; mediaIds: ReadonlyMap<string, string> };

/** `value` with each ref swapped for the photo's media id, or the item's id in `locale`. */
export const withSampleIds = <T>(value: T, { itemIds, mediaIds }: SampleIds, locale: Locale): T =>
  swap(value, (ref, kind) => {
    if (kind === "CT") return ref; // `sandbox.rows` knows the categories.
    const id = kind === "PH" ? mediaIds.get(ref) : itemIds.get(ref)?.[locale];
    if (!id) throw new Error(`Unknown sample ref: ${ref}`);
    return id;
  });

/** The refs of a plugin's items or photos, each used once. */
function givenRefs(plugin: InstalledPlugin, kind: Kind, refs: readonly (string | undefined)[]) {
  const known = new Set<string>();
  for (const ref of refs) {
    if (ref === undefined) continue;
    if (!ref.startsWith(`0000000000${kind}`))
      fail(plugin.id, `samples: make the ref ${ref} with ${MAKER[kind]}`);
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
      items.map((i) => i.ref),
    ),
    PH: givenRefs(
      plugin,
      "PH",
      plugin.samplePhotos.map((p) => p.ref),
    ),
    CT: givenRefs(
      plugin,
      "CT",
      plugin.sampleCategories.map((c) => c.ref),
    ),
  };
  for (const { key, cover, category } of plugin.samplePosts) {
    if (cover !== undefined && !known.PH.has(cover))
      fail(plugin.id, `sample post ${key}: no sample has the ref ${cover}`);
    if (category !== undefined && !known.CT.has(category))
      fail(plugin.id, `sample post ${key}: no sample has the ref ${category}`);
  }
  swap(items, (ref, kind) => {
    if (kind === "CT") fail(plugin.id, "samples: an item cannot name a sample category");
    return ref;
  });
  swap([items, plugin.samplePages], (ref, kind) => {
    if (!known[kind].has(ref)) fail(plugin.id, `samples: no sample has the ref ${ref}`);
    return ref;
  });
}
