import { z } from "zod";
import { block, lines } from "./block-parts.js";
import { IdSchema, optionalText } from "./common.js";

// Sections that show one of the website's lists. The heading and the text are the list's own, so they are the
// same on every page. A list that is empty, switched off or gone shows nothing to visitors.

const base = {
  listId: IdSchema,
  /** Shows the entries without the list's name and text above them. */
  hideTitle: z.boolean().optional(),
};

export const LIST_BLOCKS = [
  block("list-prices", {
    ...base,
    // Beside a price list with tabs: a note, a line about allergens, and tabs that stay on screen.
    sticky: z.boolean().optional(),
    asideTitle: optionalText(80),
    aside: lines(800),
    allergens: optionalText(500),
  }),
  block("list-hours", { ...base, mediaId: IdSchema.optional() }),
  block("list-people", base),
  block("list-questions", base),
  block("list-numbers", base),
  block("list-timeline", base),
  block("list-steps", base),
  block("list-reviews", base),
] as const;
