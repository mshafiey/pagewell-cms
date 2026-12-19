import { z } from "zod";
import { DateTimeSchema, IdSchema, requiredText } from "./common.js";

/**
 * The last review message on a post or page. `submitted`: sent for review (often by the AI, e.g.
 * "make this the home page"); `sent_back`: a person's reason for sending it back to draft.
 */
export const ReviewNoteSchema = z.object({
  kind: z.enum(["submitted", "sent_back"]),
  text: requiredText(1000),
  by: IdSchema,
  at: DateTimeSchema,
  /** With `submitted` on a page: the sender asks to make it the home page. The owner decides. */
  makeHome: z.boolean().optional(),
  /** Written by an AI client (the admin then says "Your AI says"). */
  byAi: z.boolean().optional(),
});
export type ReviewNote = z.infer<typeof ReviewNoteSchema>;
