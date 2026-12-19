import { dirOf, formatNumber } from "@pagewell/i18n";
import { type Block, CHART_PIE_MAX, CHART_SERIES_MAX } from "@pagewell/schemas";
import { EMPTY, type Html, html } from "../internal/html.js";
import { bars, CHART_BOX, type ChartData, lines, pie } from "./chart-svg.js";
import { opt, split } from "./parts.js";
import type { RenderContext } from "./types.js";
import { UI } from "./words.js";

// The chart section, drawn by the server (a theme prints it as `chartHtml`): the picture as SVG, a legend where there is more than one colour, the source line, and the same numbers as a table.

type Chart = Extract<Block, { type: "chart" }>;

/** The numbers in a regular shape: a pie has one series and at most 8 points; a missing value counts as 0. */
function dataOf(b: Chart, c: RenderContext): ChartData & { names: string[] } {
  const isPie = b.data.kind === "pie";
  const points = isPie ? b.data.points.slice(0, CHART_PIE_MAX) : b.data.points;
  const width = isPie ? 1 : Math.min(CHART_SERIES_MAX, Math.max(...points.map((p) => p.values.length)));
  return {
    labels: points.map((p) => p.label),
    series: Array.from({ length: width }, (_, s) => points.map((p) => p.values[s] ?? 0)),
    names: split(b.data.series).slice(0, width),
    num: (n) => formatNumber(n, c.locale, { maximumFractionDigits: 2 }),
    rtl: dirOf(c.locale) === "rtl",
  };
}

function picture(b: Chart, d: ChartData, label: string): Html {
  const kind = b.data.kind;
  const shapes =
    kind === "pie" ? pie(d.series[0] ?? []) : kind === "bar" ? bars(d) : lines(d, kind === "area");
  return html`<svg class="ch ch-${kind}" viewBox="${kind === "pie" ? CHART_BOX.pie : CHART_BOX.wide}" role="img" aria-label="${label}">${shapes}</svg>`;
}

const swatch = (i: number, text: Html | string): Html => html`<li><i class="ch-${i}"></i>${text}</li>`;

/** A pie: every slice with its value and share. Other kinds: the series' names, when there are two or more. */
function legend(b: Chart, d: ChartData & { names: string[] }, c: RenderContext): Html {
  if (b.data.kind === "pie") {
    const values = d.series[0] ?? [];
    const total = values.reduce((a, v) => a + v, 0) || 1;
    const share = (v: number) =>
      formatNumber(v / total, c.locale, { style: "percent", maximumFractionDigits: 0 });
    return html`<ul class="ch-k">${d.labels.map((l, i) => swatch(i, html`<span>${l}</span><b>${d.num(values[i] ?? 0)}</b><span>${share(values[i] ?? 0)}</span>`))}</ul>`;
  }
  if (d.series.length < 2) return EMPTY;
  return html`<ul class="ch-k">${d.series.map((_, i) => swatch(i, d.names[i] ?? d.num(i + 1)))}</ul>`;
}

/** The same numbers for everyone who cannot read the picture, or wants the exact values. */
function table(d: ChartData & { names: string[] }, c: RenderContext, caption: string): Html {
  const ui = UI[c.locale].chart;
  const heads = d.series.map(
    (_, i) => html`<th scope="col">${d.names[i] ?? (d.series.length === 1 ? ui.value : d.num(i + 1))}</th>`,
  );
  const rows = d.labels.map(
    (l, i) =>
      html`<tr><th scope="row">${l}</th>${d.series.map((s) => html`<td>${d.num(s[i] ?? 0)}</td>`)}</tr>`,
  );
  return html`<details class="ch-t"><summary>${ui.table}</summary><table><caption>${caption}</caption><thead><tr><td></td>${heads}</tr></thead><tbody>${rows}</tbody></table></details>`;
}

/** The drawing, its key, the source and the numbers as a table . */
export function chartFigure(b: Chart, c: RenderContext): Html {
  const d = dataOf(b, c);
  const label = b.data.heading || UI[c.locale].chart.label;
  return html`<figure class="ch-f">${picture(b, d, label)}${legend(b, d, c)}</figure>${opt(b.data.source, (t) => html`<p class="ch-src">${t}</p>`)}${table(d, c, label)}`;
}
