import type { CATEGORY_COLORS, CATEGORY_ICONS } from "@pagewell/schemas";
import type { IconName } from "../../shared/ui/icon";
import { TINT_CLASSES, type Tint } from "../../shared/ui/tile";

export type CategoryIcon = (typeof CATEGORY_ICONS)[number];
export type CategoryColor = (typeof CATEGORY_COLORS)[number];

export const ICON_LABELS: Record<CategoryIcon, string> = {
  news: "News",
  city: "City",
  cloud: "Weather",
  leaf: "Life",
  bike: "Transport",
  food: "Food",
  sport: "Sport",
  music: "Culture",
  work: "Business",
  school: "Schools",
  health: "Health",
  vote: "Politics",
  shop: "Shop",
  form: "Forms",
  chat: "Chat",
};

/** Sketch colour names mapped to the tint tokens. */
const TINT_OF: Record<CategoryColor, Tint> = {
  violet: "violet",
  mint: "green",
  sun: "amber",
  sky: "blue",
  rose: "pink",
  slate: "grey",
};

export const tintClass = (color: CategoryColor | null): string =>
  TINT_CLASSES[color ? TINT_OF[color] : "grey"];

export const iconName = (icon: CategoryIcon | null): IconName => (icon ? `cat-${icon}` : "tag");

/** Solid colour dots (literal class names so Tailwind finds them). */
export const SWATCH: Record<CategoryColor, string> = {
  violet: "bg-tint-violet-fg",
  mint: "bg-tint-green-fg",
  sun: "bg-tint-amber-fg",
  sky: "bg-tint-blue-fg",
  rose: "bg-tint-pink-fg",
  slate: "bg-tint-grey-fg",
};
