import { expect, it } from "vitest";
import { BlockSchema } from "./block.js";
import { BLOCK_LINE_KEYS, mapBlockFields } from "./block-fields.js";

const ID = "01JC0000000000000000000B01";
const paths = (block: unknown) => {
  const found = { words: [] as string[], other: [] as string[] };
  mapBlockFields(BlockSchema.parse(block), (value, path, words) => {
    found[words ? "words" : "other"].push(path);
    return value;
  });
  return found;
};

// A check added after `requiredText(…)` makes a new schema and loses "these are words": this test then fails.
it("tells words from ids, links and choices", () => {
  const team = { name: "Ana", role: "Baker", email: "ana@example.com", mediaId: ID };
  expect(paths({ id: ID, type: "team", data: { heading: "Us", members: [team] } })).toEqual({
    words: ["data.heading", "data.members.0.name", "data.members.0.role", "data.members.0.email"],
    other: ["data.members.0.mediaId"],
  });
  const body = { type: "doc", content: [] };
  expect(paths({ id: ID, type: "text-image", data: { body } })).toEqual({
    words: ["data.body"],
    other: ["data.imageSide"],
  });
  const tools = { name: "Writer", tools: "one\ntwo" };
  expect(paths({ id: ID, type: "roles", data: { items: [tools] } }).words).toContain("data.items.0.tools");
});

// A short text over several lines (Problem / What I did / Result) is normal; a CR stays refused.
it("lets a card's text have line breaks", () => {
  const card = (body: string) => ({ id: ID, type: "cards", data: { cards: [{ title: "Case", body }] } });
  expect(BlockSchema.safeParse(card("Problem\nWhat I did\nResult")).success).toBe(true);
  expect(BlockSchema.safeParse(card("Problem\rResult")).success).toBe(false);
  const cta = {
    id: ID,
    type: "cta",
    data: { heading: "One\ntwo", link: { label: "Go", href: "https://a.example" } },
  };
  expect(BlockSchema.safeParse(cta).success).toBe(false); // a heading stays one line
  expect(BlockSchema.safeParse({ ...cta, data: { ...cta.data, heading: "One" } }).success).toBe(true);
});

it("knows the one-item-per-line fields of each kind", () => {
  expect(BLOCK_LINE_KEYS.get("plans")).toEqual(new Set(["features"]));
  expect(BLOCK_LINE_KEYS.get("hero")).toEqual(new Set());
});
