import { z } from "zod";
import { IdSchema } from "./common.js";
import { ChangeSiteInputSchema, SitePartKeySchema } from "./site-draft.js";

// The AI's website tools. It reads one part or the map; a part the preview already changed needs its
// `rev` in `seen`.

const SeenSchema = ChangeSiteInputSchema.shape.seen
  .optional()
  .describe(
    "Part key → its rev from get_website, for every part you change that the preview already changed",
  );

export const McpGetWebsiteInputSchema = z.strictObject({
  part: SitePartKeySchema.optional().describe(
    'A part key from the map, like "page:<id>", "list:<id>" or "look"',
  ),
});
export const McpChangeWebsiteInputSchema = z.strictObject({
  changes: ChangeSiteInputSchema.shape.changes,
  seen: SeenSchema,
});

/** The step `change_website` answered: the AI takes back only its own newest one. */
export const McpUndoWebsiteInputSchema = z.strictObject({
  step: IdSchema.describe("The step your change_website answered"),
});
