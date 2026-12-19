import { LOCALES } from "@pagewell/i18n";
import type { Locale, Look } from "@pagewell/schemas";
import { readableAccents } from "./contrast.js";
import { CORNERS, FONTS, fontFaceCss } from "./fonts.js";
import { pageColours } from "./palette.js";
import type { MediaRef } from "./types.js";

// The brand: logo, colours and fonts, set in admin or drafted by the AI. Every theme gets them as
// `{{brand.*}}` and as CSS variables, so a colour change needs no new theme. Fonts come from the self-hosted list.

/** `{{brand.*}}`: the values a theme prints (the logo with its size, colours, font names). */
export function brandData(look: Look, locale: Locale, logo: MediaRef | undefined) {
  const { bg, ink } = pageColours(look);
  const font = FONTS[look.font][locale];
  return {
    ...(logo && { logo: { ...logo, alt: logo.alt ?? "" } }),
    colours: { background: bg, ink, accent: look.accent },
    fonts: { heading: font.heading, body: font.body },
    mode: look.mode ?? "light",
  };
}

/** The CSS counter style that writes the language's digits. */
const COUNTER_STYLES = { latin: "decimal", persian: "persian" } as const;

/**
 * The CSS the platform puts before `theme.css`: the brand fonts and `--brand-*` variables. Every value is an enum
 * value or a checked hex colour (`LookSchema`), so it cannot leave the style tag.
 */
export function brandCss(look: Look, locale: Locale): string {
  const base = pageColours(look);
  const font = FONTS[look.font][locale];
  const readable = readableAccents(look.accent, base);
  const vars = [
    `--brand-background:${base.bg}`,
    `--brand-ink:${base.ink}`,
    `--brand-accent:${look.accent}`,
    `--brand-accent-text:${readable.text}`,
    `--brand-accent-fill:${readable.fill}`,
    `--brand-font-heading:'${font.heading}',system-ui,sans-serif`,
    `--brand-font-body:'${font.body}',system-ui,sans-serif`,
    `--brand-heading-weight:${font.weight}`,
    `--brand-radius:${CORNERS[look.corners]}`,
    `--brand-digits:${COUNTER_STYLES[LOCALES[locale].digits]}`,
  ];
  return `${fontFaceCss(look, locale)}\n:root{${vars.join(";")}}`;
}
