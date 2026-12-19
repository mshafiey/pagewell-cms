import { describe, expect, it } from "vitest";
import { parseBlocks } from "./registry.js";

const ID = (n: number) => `01J000000000000000000000B${n}`;
const hero = (n: number, heading = "Hi") => ({ id: ID(n), type: "hero", data: { heading } });

describe("parseBlocks", () => {
  it("accepts core blocks, keeps their order and applies defaults", () => {
    const res = parseBlocks([hero(1), { id: ID(2), type: "latest-posts", data: {} }, hero(3)]);
    expect(res.ok && res.blocks.map((b) => b.id)).toEqual([ID(1), ID(2), ID(3)]);
    expect(res.ok && res.blocks[1]?.data).toMatchObject({ count: 3 });
  });

  it("refuses a pie with 9 points on save, in plain words", () => {
    const points = Array.from({ length: 9 }, (_, i) => ({ label: `P${i}`, values: [1] }));
    const res = parseBlocks([{ id: ID(1), type: "chart", data: { kind: "pie", points } }]);
    expect(res.ok ? [] : res.issues).toEqual([
      expect.objectContaining({
        path: "data.points",
        message: "A pie takes one value per point and at most 8 points",
      }),
    ]);
  });

  it("rejects an unknown type with its index", () => {
    const res = parseBlocks([hero(1), { id: ID(2), type: "carousel", data: {} }]);
    expect(res).toMatchObject({
      ok: false,
      issues: [{ index: 1, path: "type", block: `carousel ${ID(2)}` }],
    });
    const message = res.ok ? "" : res.issues[0]?.message;
    expect(message).toMatch(/^Unknown block type\. Types: hero, /);
    expect(message).toContain("text-image");
  });

  it("the unknown type error lists every type, not a cut list", () => {
    const res = parseBlocks([{ id: ID(1), type: "nope", data: {} }]);
    const message = res.ok ? "" : (res.issues[0]?.message ?? "");
    expect(message).not.toContain("…");
    for (const type of ["notes-list", "stats", "list-people"]) expect(message).toContain(type);
  });

  it("a very long unknown key is still cut", () => {
    const res = parseBlocks([{ id: ID(1), type: "hero", data: { heading: "Hi", ["k".repeat(500)]: 1 } }], {
      strict: true,
    });
    const issue = res.ok ? undefined : res.issues[0];
    expect(issue?.path.length).toBeLessThanOrEqual(201);
  });

  it("names the field of invalid data without echoing it", () => {
    const res = parseBlocks([hero(1, "secret-value-xyz".repeat(20))]);
    expect(res).toMatchObject({ ok: false, issues: [{ index: 0, path: "data.heading" }] });
    expect(JSON.stringify(res)).not.toContain("secret-value-xyz");
  });

  it("reports every bad block at once, not only the first", () => {
    const cta = { id: ID(2), type: "cta", data: {} };
    const res = parseBlocks([hero(1, ""), hero(3), cta]);
    expect(res.ok).toBe(false);
    const where = res.ok ? [] : res.issues.map((i) => `${i.index}:${i.path}`);
    expect(where).toContain("0:data.heading");
    expect(where.some((w) => w.startsWith("2:data."))).toBe(true);
  });

  it("strict refuses unknown fields (the AI), the default drops them", () => {
    const extra = {
      id: ID(1),
      type: "hero",
      data: { heading: "Hi", unknownFieldTest: 1, cta: { label: "Go", href: "/a", x: 1 } },
    };
    expect(parseBlocks([extra]).ok).toBe(true);
    const res = parseBlocks([extra], { strict: true });
    expect(res).toMatchObject({
      ok: false,
      issues: [
        { index: 0, path: "data.unknownFieldTest", message: "Unknown field", block: `hero ${ID(1)}` },
        { index: 0, path: "data.cta.x", message: "Unknown field" },
      ],
    });
  });

  it("keeps hidden next to data", () => {
    const res = parseBlocks([{ ...hero(1), hidden: true }]);
    expect(res.ok && res.blocks[0]?.hidden).toBe(true);
  });

  it("rejects a duplicate block id", () => {
    expect(parseBlocks([hero(1), hero(1)])).toMatchObject({ ok: false, issues: [{ index: 1, path: "id" }] });
  });

  it("says a block has no look, and where hidden goes, when sent inside data", () => {
    const data = { heading: "Hi", style: { background: "soft" }, layout: "split", hidden: true };
    const res = parseBlocks([{ id: ID(1), type: "hero", data }], { strict: true });
    const noLook = "A block has no look of its own: the site's theme gives every section its look";
    expect(res.ok ? [] : res.issues.map((i) => i.message)).toEqual([
      noLook,
      noLook,
      "`hidden` goes next to `data`, not inside it",
    ]);
  });

  it("a missing required field reads '<name> is required'", () => {
    const res = parseBlocks([{ id: ID(1), type: "hero", data: {} }]);
    expect(res).toMatchObject({
      ok: false,
      issues: [{ path: "data.heading", message: "heading is required" }],
    });
  });
});
