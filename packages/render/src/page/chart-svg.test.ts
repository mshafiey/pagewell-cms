import { describe, expect, it } from "vitest";
import { toHtml } from "../internal/html.js";
import { bars, lines } from "./chart-svg.js";

const data = (labels: string[]) => ({ labels, series: [labels.map(() => 1)], num: String, rtl: false });
const labelsOf = (svg: string) => [...svg.matchAll(/class="ch-l"[^>]*>([^<]*)</g)].map((m) => m[1]);

describe("chart labels use the room they have", () => {
  it("bars: five names side by side keep 11 letters, two keep their whole words", () => {
    const five = labelsOf(
      toHtml(bars(data(["Wix", "Squarespace", "Webflow", "Durable", "Pagewell hosting"]))),
    );
    expect(five).toEqual(["Wix", "Squarespace", "Webflow", "Durable", "Pagewell h…"]);
    expect(labelsOf(toHtml(bars(data(["Pagewell hosting", "Other hosting"]))))).toEqual([
      "Pagewell hosting",
      "Other hosting",
    ]);
  });

  it("lines: a label at the edge stays inside the frame", () => {
    expect(labelsOf(toHtml(lines(data(["A long first label", "B"]), false)))[0]).toHaveLength(9);
  });
});
