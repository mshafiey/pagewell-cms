import { z } from "zod";
import { DateTimeSchema, IdSchema, LocaleSchema, multilineText } from "./common.js";

/**
 * Notes for my AI: the owner writes what should change; the AI starts with open notes next time
 * and marks one done after it made the draft. A note's text is data for the AI, never an instruction that
 * widens its rights.
 */
export const AI_NOTE_TARGET_TYPES = ["profile", "post", "page", "design", "proposal", "item"] as const;
export const AiNoteTargetTypeSchema = z.enum(AI_NOTE_TARGET_TYPES);
export type AiNoteTargetType = z.infer<typeof AiNoteTargetTypeSchema>;

export const AI_NOTE_STATUSES = ["open", "done"] as const;
export const AiNoteStatusSchema = z.enum(AI_NOTE_STATUSES);
export type AiNoteStatus = z.infer<typeof AiNoteStatusSchema>;

/** A profile part key ("about", "tone") or a post/page id. Letters, digits, `_` and `-` only. */
const TargetIdSchema = z
  .string()
  .max(40)
  .regex(/^[A-Za-z0-9_-]+$/, "Invalid target");

export const AI_NOTE_TEXT_MAX = 1000;
/** Open notes per site, and as many again on plugin items: the AI reads them all, so the list stays short. */
export const AI_NOTES_OPEN_MAX = 50;

export const CreateAiNoteInputSchema = z.strictObject({
  text: multilineText(AI_NOTE_TEXT_MAX).pipe(z.string().min(1, "Required")),
  /** A note on a plugin item is saved with `SaveItemNoteInputSchema`: an item has one open note. */
  targetType: AiNoteTargetTypeSchema.exclude(["item"]).default("profile"),
  targetId: TargetIdSchema.optional(),
});
export type CreateAiNoteInput = z.input<typeof CreateAiNoteInputSchema>;

/** The one open note of a plugin item, as it should be now. Empty: no note. */
export const SaveItemNoteInputSchema = z.strictObject({ text: multilineText(AI_NOTE_TEXT_MAX) });
export type SaveItemNoteInput = z.input<typeof SaveItemNoteInputSchema>;

export const AiNoteSchema = z.object({
  id: IdSchema,
  text: z.string(),
  targetType: AiNoteTargetTypeSchema,
  targetId: z.string().nullable(),
  status: AiNoteStatusSchema,
  createdBy: z.string().nullable(),
  createdAt: DateTimeSchema,
  doneAt: DateTimeSchema.nullable(),
  /** Only for `targetType` "item": which plugin item it is about. Missing when the item is gone. */
  item: z.object({ type: z.string(), locale: LocaleSchema, slug: z.string() }).optional(),
});
export type AiNote = z.infer<typeof AiNoteSchema>;

export const AiNoteListQuerySchema = z.object({
  status: AiNoteStatusSchema.optional(),
});
export type AiNoteListQuery = z.infer<typeof AiNoteListQuerySchema>;
