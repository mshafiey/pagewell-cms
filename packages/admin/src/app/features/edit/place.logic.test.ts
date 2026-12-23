import { describe, expect, it } from "vitest";
import { type Box, placeCard, placeTag } from "./place.logic";

const view = { width: 1366, height: 768 };
const card = { width: 404, height: 300 };
const box = (left: number, top: number, width: number, height: number): Box => ({
  left,
  top,
  right: left + width,
  bottom: top + height,
});
const at = (part: Box | null, phoneRight: number | null = null) =>
  placeCard(part, phoneRight, card, view, 70);
const covers = (part: Box, p: { left: number; top: number }) =>
  p.left < part.right &&
  p.left + card.width > part.left &&
  p.top < part.bottom &&
  p.top + card.height > part.top;

describe("placeCard", () => {
  it.each([
    ["below", box(200, 100, 300, 40)],
    ["above", box(200, 600, 300, 40)],
    ["after it", box(100, 200, 300, 500)],
    ["before it", box(900, 200, 400, 500)],
    ["at the screen's edge", box(0, 100, 60, 40)],
  ])("goes %s and never on the part", (_, part) => {
    const p = at(part);
    expect(covers(part, p)).toBe(false);
    expect(p.left).toBeGreaterThanOrEqual(10);
    expect(p.left + card.width).toBeLessThanOrEqual(view.width - 10);
  });

  it("goes beside a phone-sized page, and into the corner without a part or room", () => {
    expect(at(box(500, 300, 200, 40), 890)).toEqual({ left: 906, top: 300 });
    expect(at(null)).toEqual({ left: 942, top: 84 });
    expect(at(box(40, 100, 1280, 900))).toEqual({ left: 940, top: 450 });
  });
});

describe("placeTag", () => {
  it("sits above the part, stays on the screen, and goes when the part is scrolled away", () => {
    expect(placeTag(box(200, 300, 100, 40), 80, view, 70)).toEqual({ left: 200, top: 265 });
    expect(placeTag(box(1340, 60, 100, 40), 80, view, 70)).toEqual({ left: 1278, top: 72 });
    expect(placeTag(box(200, -100, 100, 40), 80, view, 70)).toBeNull();
    expect(placeTag(null, 80, view, 70)).toBeNull();
  });

  it("sits at the start of a right-to-left part: its right side", () => {
    expect(placeTag(box(200, 300, 100, 40), 80, view, 70, true)).toEqual({ left: 220, top: 265 });
  });
});
