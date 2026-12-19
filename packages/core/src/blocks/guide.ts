import { PAGES_GUIDE_TEXT } from "./pages-guide.gen.js";

/**
 * The AI's "pages" guide: every block type, its fields with limits, and an example. Same shape as a
 * knowledge guide, so the MCP layer passes it to `buildGuides`. Text: `guide.build.ts`, checked by a test.
 */
export const PAGES_GUIDE = {
  id: "pages",
  title: "Page blocks",
  when: "Before create_draft_page: every block type, its fields with limits, and an example.",
  text: PAGES_GUIDE_TEXT,
} as const;
