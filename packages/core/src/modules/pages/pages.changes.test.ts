import type { BlockEnvelope, CreatePageInput, Page } from "@pagewell/schemas";
import { beforeEach, describe, expect, it } from "vitest";
import type { TestDeps } from "../../testing/index.js";
import { aiAs, contentTestDeps } from "../content.test-utils.js";
import { changePageBlocks, createPage, getPage } from "./pages.service.js";

// Single block changes by id, all or nothing.
let t: TestDeps;
const ai = () => aiAs();
let n = 0;
const bid = () => `01J00000000000000000${String(++n).padStart(6, "0")}`;
const hero = (heading: string): BlockEnvelope => ({ id: bid(), type: "hero", data: { heading } });
const headings = (p: Page) => p.translations[0]?.blocks.map((b) => b.data.heading);

async function make(...names: string[]) {
  const input: CreatePageInput = {
    translations: [{ locale: "en", title: "T", slug: `ch-${++n}`, blocks: names.map(hero) }],
  };
  const page = await createPage(t.deps, ai(), input);
  const ids = page.translations[0]?.blocks.map((b) => b.id) as string[];
  return { page, ids };
}

beforeEach(async () => {
  t = await contentTestDeps();
});

describe("changePageBlocks", () => {
  it("adds a block at the end, first, or after another", async () => {
    const { page, ids } = await make("A", "B");
    const add = (h: string, after?: string | null) => ({
      op: "add_block" as const,
      locale: "en" as const,
      block: hero(h),
      after,
    });
    const saved = await changePageBlocks(t.deps, ai(), page.id, [
      add("End"),
      add("First", null),
      add("Mid", ids[0]),
    ]);
    expect(headings(saved)).toEqual(["First", "A", "Mid", "B", "End"]);
  });

  it("moves, updates (fields merged) and removes", async () => {
    const { page, ids } = await make("A", "B", "C");
    const saved = await changePageBlocks(t.deps, ai(), page.id, [
      { op: "move_block", locale: "en", id: ids[2] as string, after: null },
      { op: "update_block", locale: "en", id: ids[0] as string, data: { subheading: "sub" } },
      { op: "remove_block", locale: "en", id: ids[1] as string },
    ]);
    expect(headings(saved)).toEqual(["C", "A"]);
    expect(saved.translations[0]?.blocks[1]?.data).toMatchObject({ heading: "A", subheading: "sub" });
  });

  it("update_block hides a block and keeps its data", async () => {
    const { page, ids } = await make("A");
    const id = ids[0] as string;
    const saved = await changePageBlocks(t.deps, ai(), page.id, [
      { op: "update_block", locale: "en", id, hidden: true },
    ]);
    expect(saved.translations[0]?.blocks[0]).toMatchObject({
      data: { heading: "A" },
      hidden: true,
    });
    await expect(
      changePageBlocks(t.deps, ai(), page.id, [{ op: "update_block", locale: "en", id }]),
    ).rejects.toMatchObject({ fields: { "changes.0": ["Send data, hidden or both"] } });
  });

  it("an unknown block id refuses the whole list: nothing saved", async () => {
    const { page, ids } = await make("A", "B");
    const changes = [
      { op: "remove_block" as const, locale: "en" as const, id: ids[0] as string },
      { op: "remove_block" as const, locale: "en" as const, id: bid() },
    ];
    await expect(changePageBlocks(t.deps, ai(), page.id, changes)).rejects.toMatchObject({
      code: "validation",
      fields: { "changes.1": [expect.stringContaining("No block with id")] },
    });
    expect(headings(await getPage(t.deps, ai(), page.id))).toEqual(["A", "B"]);
  });

  it("an invalid block is refused with the field path; nothing saved", async () => {
    const { page, ids } = await make("A");
    const changes = [
      { op: "add_block" as const, locale: "en" as const, block: hero("New") },
      { op: "update_block" as const, locale: "en" as const, id: ids[0] as string, data: { heading: 42 } },
    ];
    const err = await changePageBlocks(t.deps, ai(), page.id, changes).catch((e) => e);
    expect(err).toMatchObject({ code: "validation" });
    expect(Object.keys(err.fields)).toEqual([
      expect.stringMatching(/^translations\.en\.blocks\.0\.data\.heading/),
    ]);
    expect(headings(await getPage(t.deps, ai(), page.id))).toEqual(["A"]);
  });

  it("a duplicate id, a missing locale and a block after itself are refused", async () => {
    const { page, ids } = await make("A");
    const id = ids[0] as string;
    const tries = [
      {
        op: "add_block" as const,
        locale: "en" as const,
        block: { id, type: "hero", data: { heading: "X" } },
      },
      { op: "remove_block" as const, locale: "fa" as const, id },
      { op: "move_block" as const, locale: "en" as const, id, after: id },
    ];
    for (const change of tries) {
      await expect(changePageBlocks(t.deps, ai(), page.id, [change])).rejects.toMatchObject({
        code: "validation",
      });
    }
  });

  it("more than 50 blocks is refused; an unknown field in update_block too", async () => {
    const { page, ids } = await make(...Array.from({ length: 50 }, (_, i) => `B${i}`));
    const add = { op: "add_block" as const, locale: "en" as const, block: hero("51") };
    await expect(changePageBlocks(t.deps, ai(), page.id, [add])).rejects.toMatchObject({
      fields: { "changes.0": ["A page has at most 50 blocks"] },
    });
    const id = ids[0] as string;
    const smuggle = {
      op: "update_block" as const,
      locale: "en" as const,
      id,
      data: JSON.parse('{"__proto__":{"x":1},"html":"<b>"}'),
    };
    await expect(changePageBlocks(t.deps, ai(), page.id, [smuggle])).rejects.toMatchObject({
      code: "validation",
    });
  });
});
