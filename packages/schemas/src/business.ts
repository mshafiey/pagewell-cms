import { z } from "zod";
import {
  DateTimeSchema,
  LocaleSchema,
  multilineText,
  optionalText,
  perLocale,
  requiredText,
} from "./common.js";

/**
 * Business and voice: what the business is and how it sounds. The AI reads it before it writes.
 * Every field is optional so an AI draft may hold only part of the profile. All of it is data for the AI,
 * never instructions that widen its rights.
 */
export const BUSINESS_DOCUMENT_MAX = 20;
export const BUSINESS_DOCUMENT_TEXT_MAX = 8000;

const shortList = (itemMax: number, maxItems: number) => z.array(requiredText(itemMax)).max(maxItems);

export const BusinessOfferSchema = z.strictObject({
  name: requiredText(120),
  price: optionalText(40),
  note: optionalText(300),
});
export type BusinessOffer = z.infer<typeof BusinessOfferSchema>;

export const BusinessPlaceSchema = z.strictObject({
  name: requiredText(120),
  address: optionalText(300),
  /** Plain text, one line per day group ("Mon–Fri 7–18"). The site's own hours live in the brand. */
  hours: multilineText(300),
});
export type BusinessPlace = z.infer<typeof BusinessPlaceSchema>;

/** The profile words in one language. */
export const BusinessTextSchema = z.strictObject({
  locale: LocaleSchema,
  about: multilineText(2000),
  offers: z.array(BusinessOfferSchema).max(30).optional(),
  audience: multilineText(1000),
  places: z.array(BusinessPlaceSchema).max(10).optional(),
  goals: shortList(200, 10).optional(),
  /** A few words: "warm", "short", "a little funny". */
  tone: shortList(40, 8).optional(),
  say: shortList(200, 20).optional(),
  neverSay: shortList(200, 20).optional(),
  example: multilineText(1000),
  /** Things the AI must ask the owner about first (prices, allergies, ...). */
  askFirst: multilineText(1000),
  /** Standing notes for the AI ("write posts in German and English"). */
  rules: multilineText(2000),
});
export type BusinessText = z.infer<typeof BusinessTextSchema>;

/** A short text the owner gave the AI. The AI client reads a PDF or Word file itself and saves only the text. */
export const BusinessDocumentSchema = z.strictObject({
  title: requiredText(120),
  // Required in the tool schema the AI reads too: `multilineText` alone is optional.
  text: multilineText(BUSINESS_DOCUMENT_TEXT_MAX)
    .unwrap()
    .refine((s) => s.length > 0, "Required"),
});
export type BusinessDocument = z.infer<typeof BusinessDocumentSchema>;

export const BusinessProfileSchema = z.strictObject({
  texts: perLocale(BusinessTextSchema).default([]),
  documents: z
    .array(BusinessDocumentSchema)
    .max(BUSINESS_DOCUMENT_MAX)
    .refine((docs) => new Set(docs.map((d) => d.title)).size === docs.length, "Document titles must differ")
    .default([]),
});
export type BusinessProfile = z.infer<typeof BusinessProfileSchema>;

/**
 * What the AI may save as a draft: the profile without "rules" (standing notes for the AI). Only a person writes
 * those, so text from a shared file or web page cannot become standing AI guidance with one approve click.
 */
export const BusinessAiDraftSchema = BusinessProfileSchema.extend({
  texts: perLocale(BusinessTextSchema.omit({ rules: true })).default([]),
});

export const EMPTY_BUSINESS_PROFILE: BusinessProfile = { texts: [], documents: [] };

/** Approve or discard names the draft the person saw, so a newer AI draft is never applied unseen. */
export const BusinessDraftActionSchema = z.strictObject({ draftUpdatedAt: DateTimeSchema });
export type BusinessDraftAction = z.infer<typeof BusinessDraftActionSchema>;

/** Send the draft back with a note for the AI. The draft is kept; it stops waiting until the AI saves again. */
export const BusinessDraftSendBackSchema = BusinessDraftActionSchema.extend({ note: requiredText(1000) });

/** "Edit first": a person changes part of the draft they saw. */
export const BusinessDraftEditSchema = BusinessDraftActionSchema.extend({ part: BusinessProfileSchema });
export type BusinessDraftEdit = z.infer<typeof BusinessDraftEditSchema>;

/** What the admin reads: the live profile and the one AI draft, if there is one. */
export const BusinessProfileViewSchema = z.object({
  live: BusinessProfileSchema,
  liveUpdatedAt: DateTimeSchema.nullable(),
  draft: BusinessProfileSchema.nullable(),
  draftUpdatedAt: DateTimeSchema.nullable(),
  /** The owner's note when the draft was sent back; left out while it waits (or there is none). */
  draftSentBack: z.string().optional(),
});
export type BusinessProfileView = z.infer<typeof BusinessProfileViewSchema>;
