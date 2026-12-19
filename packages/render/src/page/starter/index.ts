import type { ThemeFiles } from "@pagewell/schemas";
import type { LiveTheme } from "../render.js";
import { STARTER_FRAME_CSS } from "./css.js";
import { STARTER_FRAME } from "./frame.js";
import { STARTER_SECTIONS_CSS } from "./sections-css.js";
import { STARTER_FORM_SECTIONS } from "./sections-forms.js";
import { STARTER_LIST_SECTIONS } from "./sections-lists.js";
import { STARTER_MORE_SECTIONS } from "./sections-more.js";
import { STARTER_TEXT_SECTIONS } from "./sections-text.js";

// The starter theme: plain theme files, checked like any other (`checkTheme`), so an owner's AI can read
// and change them. A site without a theme of its own is drawn with it.

export const STARTER_THEME: ThemeFiles = {
  ...STARTER_FRAME,
  ...STARTER_TEXT_SECTIONS,
  ...STARTER_MORE_SECTIONS,
  ...STARTER_LIST_SECTIONS,
  ...STARTER_FORM_SECTIONS,
  "theme.css": `${STARTER_FRAME_CSS}\n${STARTER_SECTIONS_CSS}`,
};

/** The starter theme as a live one: what a site without its own theme is drawn with. */
export const STARTER_LIVE: LiveTheme = { files: STARTER_THEME, updatedAt: "starter" };
