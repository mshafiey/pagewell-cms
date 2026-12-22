import { z } from "zod";
import { COMPANY_BLOCKS } from "./block-company.js";
import { LIST_BLOCKS } from "./block-lists.js";
import { block, card, emailText, items, LinkSchema, lines } from "./block-parts.js";
import { PERSONAL_BLOCKS } from "./block-personal.js";
import { HrefSchema, IdSchema, multilineText, optionalText, requiredText } from "./common.js";
import { EMBED_LINK_MAX, EMBED_REFUSED, embedFromLink } from "./embed.js";
import type { ListType } from "./list.js";
import { RichTextDocSchema } from "./rich-text.js";

/** A link in an `embed` block: kept as pasted, shown through `embedFromLink`. */
export const EmbedLinkSchema = z
  .string()
  .trim()
  .max(EMBED_LINK_MAX)
  .refine((link) => embedFromLink(link) !== null, { message: EMBED_REFUSED });

export const CHART_KINDS = ["bar", "line", "area", "pie"] as const;
export type ChartKind = (typeof CHART_KINDS)[number];
export const CHART_SERIES_MAX = 4;
export const CHART_PIE_MAX = 8;
/** Most slides of a `slider` block (photos, or newest posts). */
export const SLIDER_MAX = 8;

// Block text is already per locale: blocks live inside a page translation.
// Closed union of the core page blocks; the core block registry checks a page's blocks against it.
export const BlockSchema = z.discriminatedUnion("type", [
  block("hero", {
    heading: requiredText(160),
    subheading: optionalText(300),
    mediaId: IdSchema.optional(),
    cta: LinkSchema.optional(),
    /** Shows "Open now" / "Closed" from the site's opening hours. */
    openBadge: z.boolean().optional(),
  }),
  block("text-image", {
    heading: optionalText(160),
    body: RichTextDocSchema,
    mediaId: IdSchema.optional(),
    imageSide: z.enum(["start", "end"]).default("end"),
  }),
  block("cards", { heading: optionalText(160), cards: z.array(card).min(1).max(12) }),
  block("latest-posts", {
    heading: optionalText(160),
    count: z.number().int().min(1).max(12).default(3),
    categoryId: IdSchema.optional(),
  }),
  // Same data as cards on purpose: themes render services differently.
  block("services", { heading: optionalText(160), items: z.array(card).min(1).max(12) }),
  block("team", {
    heading: optionalText(160),
    members: z
      .array(
        z.object({
          name: requiredText(80),
          role: optionalText(80),
          email: emailText,
          mediaId: IdSchema.optional(),
        }),
      )
      .min(1)
      .max(24),
  }),
  block("testimonials", {
    heading: optionalText(160),
    items: z
      .array(
        z.object({
          quote: requiredText(600),
          author: requiredText(80),
          role: optionalText(80),
          stars: z.number().int().min(1).max(5).optional(),
        }),
      )
      .min(1)
      .max(12),
  }),
  block("faq", {
    heading: optionalText(160),
    items: z
      .array(z.object({ question: requiredText(200), answer: requiredText(2000) }))
      .min(1)
      .max(30),
  }),
  block("cta", { heading: requiredText(160), body: multilineText(300), link: LinkSchema }),
  block("contact", {
    heading: optionalText(160),
    intro: multilineText(500),
    showMap: z.boolean().default(false),
    address: optionalText(300),
    phone: optionalText(60),
    email: emailText,
    hours: optionalText(300),
    /** Topic chips and time slots (one per line); with either, the form sends through `/forms.js`. */
    topics: lines(300),
    slotsTitle: optionalText(120),
    slotsText: optionalText(300),
    slots: lines(400),
  }),
  // Numbers are added by the renderer, so steps never need renumbering.
  block("steps", {
    heading: optionalText(160),
    items: items(z.object({ title: requiredText(120), body: multilineText(500) }), 8),
  }),
  block("timeline", {
    heading: optionalText(160),
    // `link` makes the title a link; its label is the link's hint text (tooltip, screen readers).
    items: items(
      z.object({
        when: requiredText(30),
        title: requiredText(120),
        body: multilineText(500),
        link: LinkSchema.optional(),
      }),
      20,
    ),
  }),
  block("photo-quote", {
    mediaId: IdSchema.optional(),
    quote: requiredText(600),
    author: optionalText(80),
    role: optionalText(80),
  }),
  // A sign-up box: the address is saved for the owner's "Messages"; Pagewell sends no newsletters.
  block("newsletter", { heading: requiredText(160), body: multilineText(300), button: optionalText(40) }),
  // Numbers as a picture, drawn by the renderer (SVG) with the same numbers as a table. Each point has
  // one value per series; `series` names them, one per line (needed with two or more). A pie takes one value
  // per point and at most CHART_PIE_MAX points (`pieTooBig`, checked on save only).
  block("chart", {
    heading: optionalText(160),
    intro: multilineText(300),
    kind: z.enum(CHART_KINDS).default("bar"),
    series: lines(200),
    points: z
      .array(
        z.object({
          label: requiredText(30),
          values: z.array(z.number().min(0).max(1e12)).min(1).max(CHART_SERIES_MAX),
        }),
      )
      .min(1)
      .max(24),
    source: optionalText(200),
  }),
  // Slides to swipe: photos with a title, a caption and a link, or (`fromPosts`) the newest posts.
  block("slider", {
    heading: optionalText(160),
    fromPosts: z.boolean().default(false),
    count: z.number().int().min(2).max(SLIDER_MAX).default(4),
    slides: z
      .array(
        z.object({
          mediaId: IdSchema,
          title: optionalText(120),
          caption: optionalText(200),
          href: HrefSchema.optional(),
        }),
      )
      .max(SLIDER_MAX)
      .default([]),
  }),
  // Players of other sites (the list in `embed.ts`), loaded only after the visitor's click.
  block("embed", { heading: optionalText(160), items: items(z.object({ link: EmbedLinkSchema }), 12) }),
  block("mosaic", { heading: optionalText(160), photos: items(z.object({ mediaId: IdSchema }), 6) }),
  block("jobs", {
    heading: optionalText(160),
    intro: multilineText(300),
    items: items(
      z.object({ title: requiredText(120), meta: optionalText(120), link: LinkSchema.optional() }),
      20,
    ),
  }),
  block("side-text", { heading: requiredText(160), body: RichTextDocSchema }),
  ...COMPANY_BLOCKS,
  ...PERSONAL_BLOCKS,
  ...LIST_BLOCKS,
  // The numbers row of an About page: a big value and a short label.
  block("stats", {
    heading: optionalText(160),
    items: z
      .array(z.object({ value: requiredText(20), label: requiredText(60) }))
      .min(1)
      .max(6),
  }),
]);
/** One section of a page. The kinds one by one: `BlockSchema.options`. */
export type Block = z.infer<typeof BlockSchema>;

/** A pie draws one value per point and at most CHART_PIE_MAX points; more would be dropped unseen. */
export const PIE_RULE = `A pie takes one value per point and at most ${CHART_PIE_MAX} points`;
/** Checked on save only (the core block registry, the admin form), so reading a stored page never fails on it. */
export const pieTooBig = (block: Block): boolean =>
  block.type === "chart" &&
  block.data.kind === "pie" &&
  (block.data.points.length > CHART_PIE_MAX || block.data.points.some((p) => p.values.length !== 1));
export type BlockType = Block["type"];

/** A section that shows a list. */
export type ListBlock = Extract<Block, { type: `list-${ListType}` }>;
export const isListBlock = (b: Block): b is ListBlock => "listId" in b.data;

/** Any block: its type and data are checked later by the core block registry. */
export const BlockEnvelopeSchema = z.object({
  id: IdSchema,
  type: z.string().min(1).max(63),
  data: z.record(z.string(), z.unknown()),
  hidden: z.boolean().optional(),
});
export type BlockEnvelope = z.infer<typeof BlockEnvelopeSchema>;
