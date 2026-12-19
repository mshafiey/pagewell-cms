import type { Locale } from "@pagewell/schemas";
import type { RenderContext } from "./types.js";

// Test data only (never exported from the package).

const NAMES: Partial<Record<Locale, { site: string; home: string; about: string }>> = {
  fa: { site: "سایت من", home: "خانه", about: "درباره" },
};
const NAMES_DEFAULT = { site: "My site", home: "Home", about: "About" };

export function ctx(locale: Locale, over: Partial<RenderContext> = {}): RenderContext {
  const n = NAMES[locale] ?? NAMES_DEFAULT;
  return {
    locale,
    site: { name: n.site, url: "https://example.com" },
    menu: [
      { label: n.home, href: `/${locale}/` },
      { label: n.about, href: `/${locale}/about/` },
    ],
    links: { home: `/${locale}/` },
    media: {},
    ...over,
  };
}
