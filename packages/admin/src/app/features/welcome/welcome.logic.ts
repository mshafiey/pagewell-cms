import type { Locale, SiteSetupInput, SiteType } from "@pagewell/schemas";
import { LANGUAGES } from "../../shared/site-languages";
import type { IconName } from "../../shared/ui/icon";
import type { Tint } from "../../shared/ui/tile";

// First-time setup: three steps, then one request (`POST site-setup`).
// The page names match the core starters (`site-setup.starters.ts`).

export const STEPS = 3;

export type TypeCard = {
  id: SiteType;
  name: string;
  line: string;
  icon: IconName;
  tint: Tint;
  /** Pages after "Home". */
  pages: string[];
};

export const TYPES: readonly TypeCard[] = [
  {
    id: "blog",
    name: "Blog or personal",
    line: "Your writing and photos",
    icon: "pen",
    tint: "pink",
    pages: ["About"],
  },
  {
    id: "company",
    name: "Company",
    line: "Services, team and contact",
    icon: "building",
    tint: "blue",
    pages: ["Services", "About", "Contact"],
  },
];

/** The preview shows a light site whatever the admin theme: site colours, not admin tokens. */
export const SITE_COLOURS = {
  ink: "#16151f",
  mute: "#6b6880",
  text: "rgb(22 21 31 / 0.15)",
  line: "rgb(22 21 31 / 0.08)",
  chrome: "#f6f5fa",
} as const;

export { LANGUAGES };

export type Answers = { name: string; locales: Locale[]; type: SiteType; samples: boolean };

/** A step's answers are complete: Continue is allowed. */
export function stepDone(step: number, a: Answers): boolean {
  return step !== 0 || (a.name.trim().length > 0 && a.locales.length > 0);
}

/** Adds or removes a language; the last one stays (a site needs one). Order = the order picked. */
export function toggleLocale(locales: Locale[], id: Locale): Locale[] {
  if (!locales.includes(id)) return [...locales, id];
  return locales.length > 1 ? locales.filter((l) => l !== id) : locales;
}

export const menuOf = (type: SiteType): string[] => ["Home", ...typeCard(type).pages];

const typeCard = (id: SiteType): TypeCard => TYPES.find((t) => t.id === id) as TypeCard;

export type SummaryRow = { name: string; value: string; icon: IconName; tint: Tint };

/** 32.15: a new site has no look until its first theme, made with the owner's AI. */
export const LOOK_LATER =
  "Choose it in Edit my website, or design it with your AI. Until then visitors see “under construction”.";

/** The "ready" step: what the setup will make. */
export function summary(a: Answers): SummaryRow[] {
  const langs = LANGUAGES.filter((l) => a.locales.includes(l.id))
    .map((l) => l.name)
    .join(", ");
  return [
    {
      name: "Content",
      value: a.samples ? "Sample posts, categories and photos" : "Empty, ready for your first post",
      icon: "file",
      tint: "violet",
    },
    {
      name: "Pages",
      value: a.samples ? "Sample pages you can edit" : menuOf(a.type).join(", "),
      icon: "layout",
      tint: "green",
    },
    {
      name: "Menu",
      value: a.samples ? "Links to the sample pages" : menuOf(a.type).join(" · "),
      icon: "lines",
      tint: "amber",
    },
    {
      name: "Look",
      value: a.samples ? "The look of the sample site" : LOOK_LATER,
      icon: "palette",
      tint: "indigo",
    },
    { name: "Languages", value: langs, icon: "cat-chat", tint: "pink" },
  ];
}

export const toInput = (a: Answers): SiteSetupInput => ({ ...a, name: a.name.trim() });
