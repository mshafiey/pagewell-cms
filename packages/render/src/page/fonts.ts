import { LOCALES } from "@pagewell/i18n";
import type { FONT_PAIRS, LOOK_CORNERS, Locale, Look } from "@pagewell/schemas";

// Self-hosted fonts (no third-party requests): the server serves the files from `/fonts/`.
// An installed copy (`local()`) is used first. Only the fonts of the page's pair and locale are declared.

type FontPair = { heading: string; body: string; weight: number };

export const CORNERS: Record<(typeof LOOK_CORNERS)[number], string> = {
  sharp: "0px",
  soft: "8px",
  round: "18px",
};
/** Each pair has a version for every language. Family names match `FILES` below. */
export const FONTS: Record<(typeof FONT_PAIRS)[number], Record<Locale, FontPair>> = {
  modern: {
    en: { heading: "Space Grotesk", body: "Inter", weight: 700 },
    fa: { heading: "Vazirmatn", body: "Vazirmatn", weight: 800 },
    de: { heading: "Space Grotesk", body: "Inter", weight: 700 },
  },
  classic: {
    en: { heading: "Playfair Display", body: "Source Serif 4", weight: 700 },
    fa: { heading: "Noto Naskh Arabic", body: "Noto Naskh Arabic", weight: 700 },
    de: { heading: "Playfair Display", body: "Source Serif 4", weight: 700 },
  },
  friendly: {
    en: { heading: "Nunito", body: "Nunito", weight: 800 },
    fa: { heading: "Lalezar", body: "Vazirmatn", weight: 400 },
    de: { heading: "Nunito", body: "Nunito", weight: 800 },
  },
  paper: {
    en: { heading: "Newsreader", body: "Geist", weight: 600 },
    fa: { heading: "Vazirmatn", body: "Vazirmatn", weight: 800 },
    de: { heading: "Newsreader", body: "Geist", weight: 600 },
  },
  studio: {
    en: { heading: "IBM Plex Sans", body: "IBM Plex Sans", weight: 700 },
    fa: { heading: "Vazirmatn", body: "Vazirmatn", weight: 800 },
    de: { heading: "IBM Plex Sans", body: "IBM Plex Sans", weight: 700 },
  },
  clay: {
    en: { heading: "Young Serif", body: "Work Sans", weight: 400 },
    fa: { heading: "Vazirmatn", body: "Vazirmatn", weight: 800 },
    de: { heading: "Young Serif", body: "Work Sans", weight: 400 },
  },
  moss: {
    en: { heading: "Fraunces", body: "Manrope", weight: 600 },
    fa: { heading: "Vazirmatn", body: "Vazirmatn", weight: 800 },
    de: { heading: "Fraunces", body: "Manrope", weight: 600 },
  },
};

/** The code font of the `// label` kicker (English only; Persian keeps the body font). */
export const MONO = "IBM Plex Mono";

const FILES: Record<string, { file: string; weight: string }> = {
  "Space Grotesk": { file: "space-grotesk.woff2", weight: "300 700" },
  Inter: { file: "inter.woff2", weight: "100 900" },
  "Playfair Display": { file: "playfair-display.woff2", weight: "400 900" },
  "Source Serif 4": { file: "source-serif-4.woff2", weight: "200 900" },
  Nunito: { file: "nunito.woff2", weight: "200 1000" },
  Vazirmatn: { file: "vazirmatn.woff2", weight: "100 900" },
  "Noto Naskh Arabic": { file: "noto-naskh-arabic.woff2", weight: "400 700" },
  Lalezar: { file: "lalezar.woff2", weight: "400" },
  Geist: { file: "geist.woff2", weight: "100 900" },
  Newsreader: { file: "newsreader.woff2", weight: "200 800" },
  "IBM Plex Sans": { file: "ibm-plex-sans.woff2", weight: "100 700" },
  [MONO]: { file: "ibm-plex-mono.woff2", weight: "500" },
  "Young Serif": { file: "young-serif.woff2", weight: "400" },
  "Work Sans": { file: "work-sans.woff2", weight: "100 900" },
  Fraunces: { file: "fraunces.woff2", weight: "100 900" },
  Manrope: { file: "manrope.woff2", weight: "200 800" },
};

/** The families a page uses: its pair, plus the code font when the look's kicker needs it. */
function families(look: Look, locale: Locale): string[] {
  const pair = FONTS[look.font][locale];
  const mono = look.kicker === "code" && LOCALES[locale].latin ? [MONO] : [];
  return [...new Set([pair.heading, pair.body, ...mono])];
}

export const FONT_DIR = "/fonts/";

/** Font file names a page needs, for preload links. */
export function fontFiles(look: Look, locale: Locale): string[] {
  return families(look, locale)
    .map((f) => FILES[f]?.file ?? "")
    .filter(Boolean);
}

export function fontFaceCss(look: Look, locale: Locale): string {
  return families(look, locale)
    .map((family) => {
      const f = FILES[family];
      if (!f) return "";
      return `@font-face{font-family:"${family}";src:local("${family}"),url(${FONT_DIR}${f.file}) format("woff2");font-weight:${f.weight};font-display:swap}`;
    })
    .join("\n");
}

/** Every file the renderer can ask for (all pairs, all locales). */
export const ALL_FONT_FILES: readonly string[] = Object.values(FILES).map((f) => f.file);
