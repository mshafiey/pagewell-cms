import { describe, expect, it } from "vitest";
import { FRAME_STYLE } from "./frame-style";

describe("the editor's frame style (31.24)", () => {
  it("N5: the page is as tall as its content, so the frame that fits it ends at the footer", () => {
    expect(FRAME_STYLE).toContain(".site{min-height:0!important}");
  });

  it("S8: the last “+ Add section” always shows, nothing chosen yet", () => {
    expect(FRAME_STYLE).toContain(".pw-add:not(:has(~.pw-add))");
  });
});
