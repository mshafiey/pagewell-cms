import { z } from "zod";
import { HrefSchema, IdSchema, optionalText, wordsField } from "./common.js";
import { EMBED_ID_PATTERN, EMBED_PROVIDERS } from "./embed.js";

// Rich text is a TipTap-style JSON tree; no HTML is stored. Node and mark types and their attrs are
// allow-listed here, and the renderer maps each type to fixed output. Unknown keys are refused, so an
// editor must strip its extra link attrs (target, rel, class) before sending.
export const RICH_TEXT_LIMITS = { depth: 12, nodes: 5000, textChars: 200_000 } as const;

const NODE_TYPES = [
  "paragraph",
  "text",
  "heading",
  "bulletList",
  "orderedList",
  "listItem",
  "blockquote",
  "codeBlock",
  "hardBreak",
  "horizontalRule",
  "image",
  "embed",
  // Post parts: a titled box, a good/bad pair of boxes, a product card, an open/close stage.
  "callout",
  "pair",
  "product",
  "details",
] as const;

/** Kinds of `callout`: "in short", recipe, facts, and the two halves of a good/bad pair. */
export const CALLOUT_KINDS = ["info", "recipe", "facts", "good", "bad"] as const;

const SIMPLE_MARKS = ["bold", "italic", "underline", "strike", "code"] as const;

export const RichTextMarkSchema = z.discriminatedUnion("type", [
  z.strictObject({ type: z.enum(SIMPLE_MARKS) }),
  z.strictObject({ type: z.literal("link"), attrs: z.strictObject({ href: HrefSchema }) }),
]);

const NodeAttrsSchema = z.strictObject({
  level: z.number().int().min(1).max(6).optional(),
  start: z.number().int().min(0).max(10_000).optional(),
  language: z
    .string()
    .max(30)
    .regex(/^[a-z0-9+#-]*$/)
    .nullable()
    .optional(),
  mediaId: IdSchema.optional(),
  alt: z.string().max(250).optional(),
  provider: z.enum(EMBED_PROVIDERS).optional(),
  embedId: z.string().regex(EMBED_ID_PATTERN).optional(),
  kind: z.enum(CALLOUT_KINDS).optional(),
  /** Title of a callout, product or details part. */
  title: optionalText(120),
  /** `orderedList`: steps the reader can tick off. */
  checks: z.boolean().optional(),
  price: optionalText(30),
  href: HrefSchema.optional(),
  /** `details`: starts open. */
  open: z.boolean().optional(),
});

export interface RichTextNode {
  type: (typeof NODE_TYPES)[number];
  attrs?: z.infer<typeof NodeAttrsSchema>;
  marks?: z.infer<typeof RichTextMarkSchema>[];
  text?: string;
  content?: RichTextNode[];
}

const RichTextNodeSchema: z.ZodType<RichTextNode> = z.strictObject({
  type: z.enum(NODE_TYPES),
  attrs: NodeAttrsSchema.optional(),
  marks: z.array(RichTextMarkSchema).max(10).optional(),
  text: z.string().max(20_000).optional(),
  get content() {
    return z.array(RichTextNodeSchema).max(2000).optional();
  },
});

type Visit = { node: { text?: unknown; content?: unknown }; depth: number };

function childrenOf({ node, depth }: Visit): Visit[] {
  if (!Array.isArray(node.content)) return [];
  return node.content
    .filter((child) => typeof child === "object" && child !== null)
    .map((child) => ({ node: child, depth: depth + 1 }));
}

/** Walks the tree without recursion, so a hostile deep doc fails cleanly before parsing. */
function sizeProblem(input: unknown): string | null {
  if (typeof input !== "object" || input === null) return null;
  const stack: Visit[] = [{ node: input, depth: 0 }];
  let nodes = 0;
  let textChars = 0;
  for (let visit = stack.pop(); visit; visit = stack.pop()) {
    if (visit.depth > RICH_TEXT_LIMITS.depth) return "Document is nested too deeply";
    if (++nodes > RICH_TEXT_LIMITS.nodes) return "Document has too many nodes";
    textChars += typeof visit.node.text === "string" ? visit.node.text.length : 0;
    if (textChars > RICH_TEXT_LIMITS.textChars) return "Document has too much text";
    stack.push(...childrenOf(visit));
  }
  return null;
}

const RichTextDocShape = z.strictObject({
  type: z.literal("doc"),
  content: z.array(RichTextNodeSchema).max(2000),
});

export const RichTextDocSchema = wordsField(
  z
    .unknown()
    .superRefine((input, ctx) => {
      const problem = sizeProblem(input);
      if (problem) ctx.addIssue({ code: "custom", message: problem });
    })
    .pipe(RichTextDocShape),
);
export type RichTextDoc = z.infer<typeof RichTextDocShape>;
