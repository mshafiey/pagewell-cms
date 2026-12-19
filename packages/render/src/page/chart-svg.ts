import { type Html, html } from "../internal/html.js";
import { plain } from "./pick.js";

// The four chart kinds as plain SVG (no library, no script). Sizes are in the viewBox; the picture
// scales with the page. Colours come from the classes `ch-0`..`ch-7` (`css.ts`). In a right-to-left page
// the first point is at the right: `flip` mirrors every x.

export type ChartData = {
  labels: readonly string[];
  /** One list of values per series, each as long as `labels`. */
  series: readonly (readonly number[])[];
  /** A number as the page writes it. */
  num: (n: number) => string;
  rtl: boolean;
};

const W = 320;
const H = 190;
const TOP = 20;
const BASE = H - 24;
const SIDE = 14;
/** A label at the edge of a line chart may use the side and the frame around the picture (14px each). */
const EDGE = 4 * SIDE;

const r = (n: number) => Math.round(n * 10) / 10;
/** The top of the picture is the biggest number (also below 1: shares, rates); 1 when every number is 0. */
const maxOf = (d: ChartData) => Math.max(...d.series.flat()) || 1;
const yOf = (v: number, max: number) => BASE - (v / max) * (BASE - TOP);
const flip = (d: ChartData, x: number) => (d.rtl ? W - x : x);

/** A letter of a label (10px text) is at most about this wide. */
const LETTER = 5.8;
/** A label as it fits in `room` under the picture; the table keeps the whole text. */
const short = (label: string, room: number) => {
  const chars = [...plain(label)];
  const fit = Math.floor(room / LETTER);
  return chars.length > fit ? `${chars.slice(0, fit - 1).join("")}…` : label;
};

/** The labels under the picture: as many as fit side by side (fewer when they are long), evenly spread. `gap`:
 *  from one point to the next; `most`: the room a label has at the edge of the picture. */
function axis(d: ChartData, xOf: (i: number) => number, gap: number, most = W): Html[] {
  const fit = d.labels.some((l) => [...plain(l)].length > 6) ? 5 : 8;
  const step = Math.ceil(d.labels.length / fit);
  const room = Math.min(gap * step, most);
  return d.labels.flatMap((label, i) =>
    i % step === 0
      ? [html`<text class="ch-l" x="${r(xOf(i))}" y="${H - 6}">${short(label, room)}</text>`]
      : [],
  );
}

/** The value on each mark: only with one series and few points, where there is room. */
const marked = (d: ChartData) => d.series.length === 1 && d.labels.length <= 12;
const value = (d: ChartData, x: number, y: number, v: number): Html =>
  html`<text class="ch-v" x="${r(x)}" y="${r(y - 5)}">${d.num(v)}</text>`;

export function bars(d: ChartData): Html {
  const max = maxOf(d);
  const slot = W / d.labels.length;
  const bar = (slot * 0.7) / d.series.length;
  const rects = d.series.flatMap((values, s) =>
    values.map((v, i) => {
      const start = i * slot + slot * 0.15 + s * bar;
      const x = d.rtl ? W - start - bar : start;
      const y = yOf(v, max);
      return html`<rect class="ch-${s}" x="${r(x)}" y="${r(y)}" width="${r(bar)}" height="${r(BASE - y)}" rx="2"/>${marked(d) ? value(d, x + bar / 2, y, v) : html``}`;
    }),
  );
  return html`${rects}${axis(d, (i) => flip(d, i * slot + slot / 2), slot)}`;
}

export function lines(d: ChartData, filled: boolean): Html {
  const max = maxOf(d);
  const n = d.labels.length;
  const xOf = (i: number) => flip(d, n === 1 ? W / 2 : SIDE + (i * (W - 2 * SIDE)) / (n - 1));
  const shapes = d.series.map((values, s) => {
    const at = values.map((v, i) => `${r(xOf(i))},${r(yOf(v, max))}`);
    const first = r(xOf(0));
    const last = r(xOf(n - 1));
    const area = filled
      ? html`<polygon class="ch-a ch-${s}" points="${first},${BASE} ${at.join(" ")} ${last},${BASE}"/>`
      : html``;
    const dots = values.map(
      (v, i) =>
        html`<circle class="ch-${s}" cx="${r(xOf(i))}" cy="${r(yOf(v, max))}" r="2.6"/>${marked(d) ? value(d, xOf(i), yOf(v, max), v) : html``}`,
    );
    return html`${area}<polyline class="ch-s ch-${s}" points="${at.join(" ")}"/>${dots}`;
  });
  return html`${shapes}${axis(d, xOf, n === 1 ? W : (W - 2 * SIDE) / (n - 1), EDGE)}`;
}

/** One series as slices, from the top, clockwise. A lone slice is a full circle (an arc cannot close on itself). */
export function pie(values: readonly number[]): Html {
  const total = values.reduce((a, b) => a + b, 0);
  if (total <= 0) return html``;
  const point = (share: number) => {
    const angle = share * 2 * Math.PI - Math.PI / 2;
    return `${r(100 + 90 * Math.cos(angle))},${r(100 + 90 * Math.sin(angle))}`;
  };
  let done = 0;
  return html`${values.map((v, i) => {
    const from = done / total;
    done += v;
    const to = done / total;
    if (v <= 0) return html``;
    if (v === total) return html`<circle class="ch-${i}" cx="100" cy="100" r="90"/>`;
    return html`<path class="ch-${i}" d="M100,100 L${point(from)} A90,90 0 ${to - from > 0.5 ? 1 : 0} 1 ${point(to)} Z"/>`;
  })}`;
}

export const CHART_BOX = { wide: `0 0 ${W} ${H}`, pie: "0 0 200 200" } as const;
