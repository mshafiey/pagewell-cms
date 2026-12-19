import { describe, expect, it } from "vitest";
import { type Block, BlockSchema, CHART_PIE_MAX, pieTooBig } from "./block.js";

// A pie draws one value per point and at most CHART_PIE_MAX points; more would be dropped unseen.
const points = (n: number, values = [1]) => Array.from({ length: n }, (_, i) => ({ label: `P${i}`, values }));
const chart = (kind: string, list: ReturnType<typeof points>, series?: string): Block =>
  BlockSchema.parse({
    id: "01JC000000000000000000CH01",
    type: "chart",
    data: { kind, series, points: list },
  });

describe("chart block: pie limits", () => {
  it("8 points with one value each are fine", () => {
    expect(pieTooBig(chart("pie", points(CHART_PIE_MAX)))).toBe(false);
  });

  it("9 points or a point with two values are too big, but still read (reading never fails)", () => {
    expect(pieTooBig(chart("pie", points(CHART_PIE_MAX + 1)))).toBe(true);
    expect(pieTooBig(chart("pie", points(2, [1, 2])))).toBe(true);
  });

  it("a bar chart may have more points and values", () => {
    expect(pieTooBig(chart("bar", points(12, [1, 2]), "A\nB"))).toBe(false);
  });
});
