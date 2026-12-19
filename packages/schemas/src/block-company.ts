import { z } from "zod";
import { block, IconSchema, items, LinkSchema, lines } from "./block-parts.js";
import { HrefSchema, multilineText, optionalText, requiredText } from "./common.js";

// Sections for a company or product site. Clicks (approve / reject, tabs, the price switch)
// are radio inputs: no script.
export const COMPANY_BLOCKS = [
  block("proposal", {
    kicker: optionalText(80),
    heading: requiredText(160),
    lede: optionalText(400),
    cta: LinkSchema.optional(),
    cta2: LinkSchema.optional(),
    note: multilineText(120),
    agent: requiredText(60),
    intro: multilineText(200),
    items: items(z.object({ title: requiredText(120), meta: optionalText(120) }), 5),
    approve: requiredText(30),
    reject: requiredText(30),
    log: optionalText(120),
  }),
  block("logos", { label: optionalText(80), items: items(z.object({ name: requiredText(40) }), 10) }),
  block("connect", {
    heading: requiredText(160),
    body: multilineText(400),
    tags: lines(300),
    step1: optionalText(120),
    url: HrefSchema,
    step2: optionalText(120),
    toolsTitle: optionalText(80),
    items: items(z.object({ name: requiredText(60), text: multilineText(120) }), 12),
  }),
  block("rules", {
    heading: optionalText(160),
    canTitle: requiredText(60),
    can: lines(1500),
    neverTitle: requiredText(60),
    never: lines(1500),
  }),
  block("roles", {
    heading: optionalText(160),
    intro: multilineText(300),
    items: items(z.object({ name: requiredText(40), tools: lines(800) }), 6),
  }),
  block("apps", {
    heading: optionalText(160),
    items: items(
      z.object({
        icon: IconSchema,
        title: requiredText(60),
        body: multilineText(200),
        meta: optionalText(120),
        status: z.enum(["ready", "soon"]).or(z.literal("")).optional(),
      }),
      12,
    ),
  }),
  block("band", {
    heading: optionalText(160),
    items: items(z.object({ title: requiredText(80), body: multilineText(300) }), 4),
  }),
  block("plans", {
    heading: optionalText(160),
    monthly: optionalText(40),
    yearly: optionalText(60),
    note: multilineText(200),
    items: items(
      z.object({
        name: requiredText(40),
        for: optionalText(120),
        price: requiredText(20),
        yearPrice: optionalText(20),
        per: optionalText(30),
        note: multilineText(120),
        features: lines(1200),
        link: LinkSchema.optional(),
        best: z.boolean().optional(),
      }),
      4,
    ),
  }),
  block("compare", {
    heading: optionalText(160),
    columns: requiredText(200),
    items: items(z.object({ label: requiredText(80), values: requiredText(200) }), 30),
  }),
  block("costs", {
    heading: optionalText(160),
    body: multilineText(400),
    items: items(z.object({ what: requiredText(80), who: optionalText(80), price: requiredText(30) }), 10),
  }),
] as const;
