import type { Block } from "@pagewell/schemas";
import { describe, expect, it } from "vitest";
import { ctx } from "./fixtures.test-utils.js";
import { platformPieces } from "./platform.js";

const BAD = "<script>x</script>";
const c = ctx("en", { captchaSiteKey: BAD });
const block = (type: string, data: Record<string, unknown>) =>
  ({ id: `B-${type}`, type, data }) as unknown as Block;

describe("platformPieces", () => {
  it("escapes every owner word in the forms and the chart", () => {
    const blocks = [
      block("contact", { heading: BAD, topics: BAD, slots: "" }),
      block("newsletter", { heading: BAD, button: BAD }),
      block("recommend", { button: BAD }),
      block("chart", {
        kind: "bar",
        heading: BAD,
        source: BAD,
        series: BAD,
        points: [{ label: BAD, values: [1] }],
      }),
    ];
    const all = JSON.stringify([...platformPieces(blocks, c).values()]);
    expect(all).not.toContain("<script>x");
    expect(all).toContain("&lt;script&gt;");
    expect([...platformPieces(blocks, c).keys()]).toHaveLength(4);
  });

  it("gives other kinds nothing, and an embed with no player nothing", () => {
    const pieces = platformPieces(
      [block("hero", {}), block("embed", { items: [{ link: "https://example.com/x" }] })],
      c,
    );
    expect(pieces.size).toBe(0);
  });

  it("draws a click-to-load player with the site script for a known service", () => {
    const pieces = platformPieces(
      [block("embed", { items: [{ link: "https://www.youtube.com/watch?v=dQw4w9WgXcQ" }] })],
      ctx("fa"),
    );
    const embed = pieces.get("B-embed")?.embedHtml ?? "";
    expect(embed).toContain("data-pw-embed=");
    expect(embed).toContain('<script type="module" src="/ui.js"></script>');
  });

  it("writes the contact form with topic chips when the section has topics", () => {
    const form = platformPieces([block("contact", { topics: "Sales\nHelp", slots: "" })], c).get("B-contact");
    expect(form?.formHtml).toContain('name="topic" value="Sales" data-label="What is it about?" checked');
    expect(form?.formHtml).toContain('data-pw-form="request"');
  });
});
