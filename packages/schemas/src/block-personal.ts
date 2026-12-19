import { z } from "zod";
import { block, DateSchema, items, LinkSchema, lines } from "./block-parts.js";
import { IdSchema, multilineText, optionalText, requiredText } from "./common.js";

// Sections for a personal site. Distances are stored in km and climbs in metres; the page shows a km/miles switch.
const km = z.number().min(0).max(10000).optional();
const metres = z.number().int().min(0).max(10000).optional();
/** Heights along a walk in metres, for the drawn profile: "120, 140, 180". */
const heights = z
  .string()
  .trim()
  .max(800)
  .regex(/^[\d\s,]*$/, "Numbers only, separated by commas")
  .optional();
const stars = z.number().int().min(1).max(5).optional();

export const PERSONAL_BLOCKS = [
  // "Now" cards: next walk, reading now (with a progress bar).
  block("now", {
    heading: optionalText(160),
    items: items(
      z.object({
        label: requiredText(60),
        title: requiredText(120),
        meta: optionalText(120),
        progress: z.number().int().min(0).max(100).optional(),
        link: LinkSchema.optional(),
      }),
      4,
    ),
  }),
  block("walk", {
    kicker: optionalText(60),
    heading: requiredText(160),
    body: multilineText(600),
    mediaId: IdSchema.optional(),
    km,
    climb: metres,
    time: optionalText(30),
    heights,
    profile: optionalText(80),
    link: LinkSchema.optional(),
  }),
  block("walks", {
    heading: optionalText(160),
    map: z.boolean().optional(),
    items: items(
      z.object({
        name: requiredText(80),
        region: optionalText(60),
        level: optionalText(30),
        km,
        climb: metres,
        time: optionalText(30),
        text: multilineText(300),
        mediaId: IdSchema.optional(),
        /** Pin position on the drawn map, 0–100 from the start edge and from the top. */
        x: z.number().min(0).max(100).optional(),
        y: z.number().min(0).max(100).optional(),
        link: LinkSchema.optional(),
      }),
      24,
    ),
  }),
  block("books", {
    heading: optionalText(160),
    goalLabel: optionalText(60),
    goalDone: z.number().int().min(0).max(1000).optional(),
    goalTotal: z.number().int().min(1).max(1000).optional(),
    goalNote: optionalText(160),
    items: items(
      z.object({
        title: requiredText(120),
        author: optionalText(80),
        shelf: requiredText(30),
        lang: optionalText(20),
        year: optionalText(10),
        stars,
        note: multilineText(500),
        line: optionalText(300),
      }),
      60,
    ).refine((list) => new Set(list.map((b) => b.shelf)).size <= 8, "At most 8 shelves"),
  }),
  block("packing", {
    heading: optionalText(160),
    body: multilineText(400),
    items: items(z.object({ name: requiredText(60), weight: optionalText(20) }), 30),
  }),
  block("notes-list", {
    heading: optionalText(160),
    items: items(
      z.object({
        date: DateSchema,
        title: requiredText(160),
        text: multilineText(300),
        tags: lines(200),
        link: LinkSchema.optional(),
      }),
      40,
    ),
  }),
  /** A photo beside a small form (book and one line why) and a short kicker above the heading. */
  block("recommend", {
    heading: optionalText(160),
    intro: multilineText(300),
    button: optionalText(30),
    kicker: optionalText(40),
    mediaId: IdSchema.optional(),
  }),
] as const;
