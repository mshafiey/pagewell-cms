import type { COLOUR_SETS, LOOK_BASES, LOOK_MODES, Look } from "@pagewell/schemas";
import { contrast, hexToRgb } from "./contrast.js";

export const BASES: Record<(typeof LOOK_BASES)[number], { bg: string; ink: string }> = {
  white: { bg: "#ffffff", ink: "#17161f" },
  cream: { bg: "#fbf6ee", ink: "#2a2119" },
  grey: { bg: "#f3f4f7", ink: "#121826" },
  dark: { bg: "#15141c", ink: "#f1eff7" },
  paper: { bg: "#f7f4ee", ink: "#1b1a17" },
  studio: { bg: "#f7f7f4", ink: "#16163a" },
  clay: { bg: "#fbf1e7", ink: "#3a1f14" },
  moss: { bg: "#eef0e8", ink: "#1f2a22" },
};

type Colours = { bg: string; ink: string; accent: string };
type Set = Record<(typeof LOOK_MODES)[number], Colours>;

/** The eight colour sets. The accent is the one a set starts with; the owner can change it. */
export const SETS: Record<(typeof COLOUR_SETS)[number], Set> = {
  tomato: { light: c("#ffffff", "#2b1720", "#cf3a28"), dark: c("#21121a", "#fbeee8", "#ff7a5c") },
  mono: { light: c("#ffffff", "#14181f", "#14181f"), dark: c("#101216", "#f2f3f5", "#f2f3f5") },
  sea: { light: c("#e6f3f9", "#13293a", "#1f5f8b"), dark: c("#0d2130", "#e9f4fa", "#6cc3ee") },
  violet: { light: c("#f1edff", "#231c45", "#5b49c7"), dark: c("#17132c", "#f0edff", "#a99bff") },
  forest: { light: c("#e8f4e6", "#16301f", "#2f7d4f"), dark: c("#0f2117", "#eaf6ec", "#74d196") },
  sun: { light: c("#fff3cc", "#33270a", "#f2b705"), dark: c("#241c08", "#fff5d9", "#f7c93a") },
  rose: { light: c("#ffe9ef", "#3d1526", "#c23a68"), dark: c("#2a0f1b", "#ffecf2", "#ff8fb4") },
  sand: { light: c("#f3e9da", "#3a2a1c", "#9a5a2c"), dark: c("#221a13", "#f7eee2", "#e0a26c") },
};

function c(bg: string, ink: string, accent: string): Colours {
  return { bg, ink, accent };
}

const DARK_INK = "#17161f";
const LIGHT_INK = "#f6f5fa";

/** The text colour that reads best on a page colour the owner chose: soft black or white, else pure (always 4.5). */
export function inkOn(bg: string): string {
  const page = hexToRgb(bg);
  const best = (dark: string, light: string) =>
    contrast(hexToRgb(dark), page) >= contrast(hexToRgb(light), page) ? dark : light;
  const soft = best(DARK_INK, LIGHT_INK);
  return contrast(hexToRgb(soft), page) >= 4.5 ? soft : best("#000000", "#ffffff");
}

/** Page and text colour of a look: own colour, else its set, else the older base (a stored look is never rewritten). */
export function pageColours(look: Look): { bg: string; ink: string } {
  if (look.bg) return { bg: look.bg, ink: inkOn(look.bg) };
  if (look.set) return SETS[look.set][look.mode ?? "light"];
  return BASES[look.base];
}
