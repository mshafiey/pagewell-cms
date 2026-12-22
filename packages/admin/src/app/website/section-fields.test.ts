import { BLOCK_LINE_KEYS, BlockSchema } from "@pagewell/schemas";
import { describe, expect, it } from "vitest";
import type { DataField } from "../forms/data-fields";
import { SECTION_FIELDS } from "./section-fields.gen";

// Builds the inputs of every core section from the block schemas, so a new block or field gets its form
// without admin code. The admin imports no schema at run time, so the result is a generated file.

/** What this needs of a Zod schema, by its public definition. */
type Schema = {
  def: { type: string; innerType?: Schema; element?: Schema; options?: Schema[] };
  shape?: Record<string, Schema>;
  options?: unknown[];
  maxLength?: number | null;
  safeParse(value: unknown): { success: boolean };
};

/** Plain words for a key, or for one key of one section (`type.key`). */
const LABELS: Record<string, string> = {
  mediaId: "Photo",
  href: "Link address",
  url: "Address",
  cta: "Button",
  cta2: "Second button",
  kicker: "Small line above the heading",
  lede: "Introduction",
  meta: "Small line below",
  per: "What the price is for, like “a month”",
  best: "Mark as the best choice",
  km: "Distance (km)",
  climb: "Climb (m)",
  heights: "Heights along the walk in metres, with commas between",
  profile: "Text for the drawing of the heights",
  x: "Place on the map from the start, in percent",
  y: "Place on the map from the top, in percent",
  hideTitle: "Hide the name and text of the list",
  sticky: "Keep the tabs on screen while a visitor scrolls",
  asideTitle: "Title of the note beside the list",
  aside: "Note beside the list",
  openBadge: "Show whether you are open now",
  fromPosts: "Show the newest posts",
  imageSide: "Place of the photo",
  "books.lang": "Language of the book",
  "books.line": "Quote",
  "proposal.agent": "Title of the box",
  "proposal.approve": "Text of the “yes” button",
  "proposal.reject": "Text of the “no” button",
  "proposal.log": "Small line at the end of the box",
};
/** The choices a person would not understand, in plain words. */
const CHOICES: Record<string, Record<string, string>> = {
  imageSide: { start: "Before the text", end: "After the text" },
};
const ONE: Record<string, string> = { cards: "Card", members: "Person", slides: "Slide", photos: "Photo" };

const words = (key: string) => key.replace(/([A-Z]|\d+)/g, " $1").toLowerCase();
const labelOf = (type: string, key: string) =>
  LABELS[`${type}.${key}`] ?? LABELS[key] ?? words(key).replace(/^./, (c) => c.toUpperCase());

const open = (schema: Schema): Schema => (schema.def.innerType ? open(schema.def.innerType) : schema);

function textField(type: string, key: string, schema: Schema): DataField {
  const max = schema.maxLength ?? 2000;
  const base = { key, label: labelOf(type, key) };
  if (!schema.safeParse("a\nb").success) return { ...base, kind: "text", max };
  const rows = BLOCK_LINE_KEYS.get(type)?.has(key);
  return { ...base, kind: "area", max, ...(rows && { rows }) };
}

/** The fields without an input, as `type.key`: the AI changes those. */
const skipped: string[] = [];
function skip(type: string, key: string): null {
  skipped.push(`${type}.${key}`);
  return null;
}

/** Null for what has no input yet: the id of a list or category, and a list of plain numbers (or with one inside). */
function fieldOf(type: string, key: string, wrapped: Schema): DataField | null {
  const schema = open(wrapped);
  const base = { key, label: labelOf(type, key) };
  const choices = [schema, ...(schema.def.options ?? [])].find((s) => s.def.type === "enum")?.options;
  if (choices)
    return {
      ...base,
      kind: "choice",
      choices: choices as string[],
      ...(CHOICES[key] && { names: CHOICES[key] }),
    };
  if (key === "mediaId") return { ...base, kind: "photo" };
  if (key.endsWith("Id")) return skip(type, key);
  switch (schema.def.type) {
    case "string":
    case "union":
      return textField(type, key, schema);
    case "number":
      return { ...base, kind: "number" };
    case "boolean":
      return { ...base, kind: "check" };
    case "object":
      return {
        ...base,
        kind: "group",
        ...(wrapped.safeParse(undefined).success && { optional: true }),
        fields: fieldsOf(type, schema),
      };
    case "array": {
      const element = open(schema.def.element as Schema);
      const fields = fieldsOf(type, element);
      if (fields.length === 0 || fields.length < Object.keys(element.shape ?? {}).length)
        return skip(type, key);
      return { ...base, kind: "entries", one: ONE[key] ?? "Entry", fields };
    }
    default:
      // The only other kind of field is a rich text: its schema is a pipe.
      expect(schema.safeParse({ type: "doc", content: [] }).success, `${type}.${key}`).toBe(true);
      return { ...base, kind: "rich" };
  }
}

const fieldsOf = (type: string, schema: Schema): DataField[] =>
  Object.entries(schema.shape ?? {}).flatMap(([key, field]) => fieldOf(type, key, field) ?? []);

const built = Object.fromEntries(
  BlockSchema.options.map((o) => [
    o.shape.type.value,
    fieldsOf(o.shape.type.value, o.shape.data as unknown as Schema),
  ]),
);

const HEADER = `// Generated by section-fields.test.ts from the block schemas. Do not edit: run \`pnpm vitest run section-fields -u\`.
import type { DataField } from "../forms/data-fields";

`;

describe("the inputs of the sections", () => {
  it("match the block schemas (update: pnpm vitest run section-fields -u)", async () => {
    const source = `${HEADER}export const SECTION_FIELDS: Record<string, readonly DataField[]> = ${JSON.stringify(built)};\n`;
    await expect(source).toMatchFileSnapshot("./section-fields.gen.ts");
  });

  it("leave out only these fields; a new one gets an input, or a line here and in ADR 0074", () => {
    expect(skipped).toEqual([
      "latest-posts.categoryId",
      "chart.values",
      "chart.points",
      "list-prices.listId",
      "list-hours.listId",
      "list-people.listId",
      "list-questions.listId",
      "list-numbers.listId",
      "list-timeline.listId",
      "list-steps.listId",
      "list-reviews.listId",
    ]);
  });

  it("know texts, rich text, photos, links and entries", () => {
    const kinds = (type: string) => SECTION_FIELDS[type]?.map((f) => `${f.key}:${f.kind}`);
    expect(kinds("text-image")).toEqual(["heading:text", "body:rich", "mediaId:photo", "imageSide:choice"]);
    expect(kinds("hero")).toContain("cta:group");
    expect(kinds("cards")).toContain("cards:entries");
  });
});
