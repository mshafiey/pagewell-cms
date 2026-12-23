import { slugify } from "@pagewell/i18n";
import type { BlockEnvelope, Locale, SiteType } from "@pagewell/schemas";

// What each site type starts with: the pages the main menu links to after "Home". They carry their
// names only; the site shows "under construction" until its first theme, and the owner's AI
// writes the words.

type PageText = { title: string; blocks: Omit<BlockEnvelope, "id">[] };
/** A starting page in every language. */
export type StarterPage = { key: string; t: Record<Locale, PageText> };

const named = (title: string): PageText => ({ title, blocks: [] });

const about: StarterPage = {
  key: "about",
  t: { en: named("About"), fa: named("درباره ما"), de: named("Über uns") },
};
const services: StarterPage = {
  key: "services",
  t: { en: named("Services"), fa: named("خدمات"), de: named("Leistungen") },
};
const contactForm = (title: string, heading: string): PageText => ({
  title,
  blocks: [{ type: "contact", data: { heading, showMap: false } }],
});
const contact: StarterPage = {
  key: "contact",
  t: {
    en: contactForm("Contact", "Contact us"),
    fa: contactForm("تماس", "تماس با ما"),
    de: contactForm("Kontakt", "Schreiben Sie uns"),
  },
};

/** The front page: empty, ready for its first section. Every new site gets one. */
export const HOME: StarterPage = {
  key: "home",
  t: { en: named("Home"), fa: named("خانه"), de: named("Startseite") },
};

export const STARTERS: Record<SiteType, StarterPage[]> = {
  blog: [about],
  company: [services, about, contact],
};

/** The page's address in one language, from its title. */
export const starterSlug = (text: PageText, locale: Locale) => slugify(text.title, locale);
