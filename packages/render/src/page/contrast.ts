// Readable accent colours (WCAG 2 contrast). An owner may pick any accent, so the renderer derives the
// colours it puts text on or in from it, instead of trusting the accent itself.

type Rgb = [number, number, number];

/** `#rgb`, `#rrggbb` or `#rrggbbaa` (alpha ignored), as `ColorSchema` allows. */
export function hexToRgb(hex: string): Rgb {
  const h = hex.slice(1);
  const full = h.length === 3 ? [...h].map((c) => c + c).join("") : h.slice(0, 6);
  return [0, 2, 4].map((i) => Number.parseInt(full.slice(i, i + 2), 16)) as Rgb;
}

const toHex = (c: Rgb) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`;
const mix = (a: Rgb, b: Rgb, t: number): Rgb =>
  [0, 1, 2].map((i) => (a[i] ?? 0) * (1 - t) + (b[i] ?? 0) * t) as Rgb;

function luminance(c: Rgb): number {
  const [r, g, b] = c.map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  }) as Rgb;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: Rgb, b: Rgb): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

/** Moves `color` toward `toward` in small steps until `ok` holds (at the end it is `toward`). */
function shift(color: Rgb, toward: Rgb, ok: (c: Rgb) => boolean): string {
  for (let t = 0; t < 1; t += 0.05) {
    const c = mix(color, toward, t);
    if (ok(c)) return toHex(c);
  }
  return toHex(toward);
}

/** Small text needs 4.5:1; a little more leaves room for rounding and the `.85` opacity some text uses. */
const TEXT = 4.6;
const ON_FILL = 5.5;
const WHITE: Rgb = [255, 255, 255];
const BLACK: Rgb = [0, 0, 0];

/**
 * `text`: the accent for links and kickers on the page and on its soft tint.
 * `fill`: the accent as a background under white text (buttons, brand bands).
 */
export function readableAccents(accent: string, base: { bg: string; ink: string }) {
  const a = hexToRgb(accent);
  const bg = hexToRgb(base.bg);
  const soft = mix(bg, a, 0.09);
  return {
    text: shift(a, hexToRgb(base.ink), (c) => contrast(c, bg) >= TEXT && contrast(c, soft) >= TEXT),
    fill: shift(a, BLACK, (c) => contrast(c, WHITE) >= ON_FILL),
  };
}
