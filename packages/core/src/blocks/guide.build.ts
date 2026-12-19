import { BlockSchema, LIST_TYPES, type Locale, LocaleSchema, toJsonSchema } from "@pagewell/schemas";
import type { SampleBlock } from "../modules/sandbox/sample.js";
import { SAMPLES } from "../modules/sandbox/samples/index.js";
import { fieldList } from "./fields.js";
import { BLOCK_PURPOSES } from "./purposes.js";

// Builds the AI's "pages" guide from the block list, so it can never name a block or field that does
// not exist. Examples come from the sandbox samples, lists cut to two items. Building it costs tens of
// milliseconds, too much for a cold start, so `guide.test.ts` writes the text to `pages-guide.gen.ts`.
export const EXAMPLE_BLOCK_ID = "01JC00000000000000000000B1";
const EXAMPLE_LIST_ID = "01JC00000000000000000000A1";
/** The guide is written in the first supported locale; its examples come from the same one. */
const GUIDE_LOCALE = LocaleSchema.options[0] as Locale;
type Json = Record<string, unknown>;

/** One rich text with a link mark, shown in the guide header (checked against the schema in guide.test.ts). */
export const RICH_TEXT_LINK_EXAMPLE = {
  type: "doc",
  content: [
    {
      type: "paragraph",
      content: [
        { type: "text", text: "Read " },
        {
          type: "text",
          text: "our story",
          marks: [{ type: "link", attrs: { href: "https://example.com/story" } }],
        },
      ],
    },
  ],
};

/**
 * Blocks with their own rows: the samples keep rows in lists, so these examples are written here. They
 * stay short on purpose; the guide sends rows to lists.
 */
const ROW_EXAMPLES: Record<string, SampleBlock> = {
  team: { type: "team", data: { heading: "Our team", members: [{ name: "Alex Example", role: "Founder" }] } },
  testimonials: {
    type: "testimonials",
    data: { items: [{ quote: "Friendly and quick.", author: "A happy customer", stars: 5 }] },
  },
  faq: { type: "faq", data: { items: [{ question: "Do you deliver?", answer: "Yes, in the city." }] } },
  steps: { type: "steps", data: { items: [{ title: "Write to us", body: "We answer within a day." }] } },
  timeline: { type: "timeline", data: { items: [{ when: "2024", title: "We opened", body: "" }] } },
  stats: { type: "stats", data: { items: [{ value: "120", label: "happy customers" }] } },
};

/** Lists cut to two items, deep. */
function shorten(value: unknown): unknown {
  if (Array.isArray(value)) return value.slice(0, 2).map(shorten);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, shorten(v)]));
  }
  return value;
}

function firstSampleBlocks(): Map<string, SampleBlock> {
  const found = new Map<string, SampleBlock>(Object.entries(ROW_EXAMPLES));
  for (const sample of Object.values(SAMPLES))
    for (const page of sample.pages)
      for (const block of page.t[GUIDE_LOCALE].blocks)
        if (!found.has(block.type)) found.set(block.type, block);
  return found;
}

/** A sample block as the AI sends it: with an id, shortened when the short one still passes its schema. */
export function exampleBlocks(): Map<string, unknown> {
  const out = new Map<string, unknown>();
  for (const [type, block] of firstSampleBlocks()) {
    const full = { id: EXAMPLE_BLOCK_ID, ...block };
    const short = shorten(full);
    const schema = BlockSchema.options.find((o) => o.shape.type.value === type);
    out.set(type, schema?.safeParse(short).success ? short : full);
  }
  // A list section shows a list by its id: the example is the same for every type.
  for (const type of LIST_TYPES)
    out.set(`list-${type}`, {
      id: EXAMPLE_BLOCK_ID,
      type: `list-${type}`,
      data: { listId: EXAMPLE_LIST_ID },
    });
  return out;
}

const HEADER = `# Page blocks

A page has \`translations\` (one per language), each with \`title\`, \`slug\` and \`blocks\`. Every block is
\`{ "id": …, "type": …, "data": { … } }\`, plus \`"hidden": true\` to keep it from visitors:
- \`id\`: 26 characters from 0–9 and A–Z without I, L, O, U, different for each block of the page
  (for example 01JC00000000000000000000B1, 01JC00000000000000000000B2).
- \`type\`: one of the names below, exactly.
- \`data\`: only the fields listed for that type (\`*\` = required). Unknown fields are refused.
- The look of every block comes from the site's theme: a block has no colour or layout of its own.
- Images: \`mediaId\` is a photo's id: upload one with \`upload_media_to_draft\` (no \`postId\` needed for a
  page) or pick one from \`list_media\`. Example: \`{ "type": "text-image", "data": { "mediaId": "<id>", ... } }\`.
  Change one block's photo with \`update_draft_page\` \`changes\`: \`update_block\` and \`{ "mediaId": "<id>" }\`. Ids, names, phone numbers, emails and links in the
  examples are made-up samples: never copy them into a draft.
- Dates (\`date\` fields): \`YYYY-MM-DD\`, a real calendar day (for example 2026-12-15).
- Languages: an update with \`translations\` changes only the languages you send; the others stay as they are.
  In a language you send, \`seoTitle\` and \`seoDescription\` you leave out stay too; send "" to remove one.
- Normal page text: use \`text-image\` (rich text body, photo optional).
- Rows (prices, hours, people, questions, numbers, timeline, steps, reviews): make a list with \`change_website\`
  (\`add_list\`, \`add_list_entry\`) and show it with its \`list-<type>\` block. Do not type rows into \`faq\`,
  \`team\`, \`testimonials\` or other blocks with their own items: the owner keeps lists in one place.
- Rich text fields (\`body\`) are the same JSON as a post body. A link is a mark on a text (href: https://… or a
  /path on this site that starts with the language, like the \`urls\` of a published item): \`${JSON.stringify(RICH_TEXT_LINK_EXAMPLE)}\`.
`;

type Option = (typeof BlockSchema.options)[number];

function section(schema: Option, example: unknown): string {
  const type = schema.shape.type.value;
  const json = toJsonSchema(schema) as { properties: { data: Json } };
  return [
    `## ${type}`,
    BLOCK_PURPOSES[type],
    `- data: ${fieldList(json.properties.data)}`,
    `- example: \`${JSON.stringify(example)}\``,
  ].join("\n");
}

/** The whole guide text: the header, then one section per core block. */
export function buildPagesGuideText(): string {
  const examples = exampleBlocks();
  return [HEADER, ...BlockSchema.options.map((o) => section(o, examples.get(o.shape.type.value)))].join(
    "\n\n",
  );
}
