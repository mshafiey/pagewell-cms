import { z } from "zod";
import { HrefSchema, IdSchema, multilineText, requiredText, wordsField } from "./common.js";
import { CATEGORY_ICONS } from "./taxonomy.js";

// Building parts of the page block schemas.
export const LinkSchema = z.object({ label: requiredText(60), href: HrefSchema });

/** One kind of section: its content only (the look is the theme's); `hidden` keeps it from visitors. */
export function block<T extends string, S extends z.ZodRawShape>(type: T, data: S) {
  return z.object({
    id: IdSchema,
    type: z.literal(type),
    data: z.object(data),
    hidden: z.boolean().optional(),
  });
}

/** A line icon from the category set; "" (an empty form field) means none. */
export const IconSchema = z
  .union([z.enum(CATEGORY_ICONS), z.literal("")], { error: `Use one of: ${CATEGORY_ICONS.join(", ")}` })
  .optional();

/** A list of 1 to `max` items. */
export const items = <T extends z.ZodType>(item: T, max: number) => z.array(item).min(1).max(max);

const LINES = z.registry<{ lines: true }>();
/** One item per line (tags, tool lists, plan features): edited as one text box. */
export const lines = (max: number) => {
  const schema = multilineText(max);
  LINES.add(schema, { lines: true });
  return schema;
};
export const isLinesField = (schema: unknown): boolean => schema instanceof z.ZodType && LINES.has(schema);

/** An email address shown on the page. */
export const emailText = wordsField(z.string().email().max(254).optional());

export const card = z.object({
  icon: IconSchema,
  title: requiredText(120),
  body: multilineText(500),
  mediaId: IdSchema.optional(),
  link: LinkSchema.optional(),
});

/** Zod runs this even when the format check failed, so it must never throw. */
function isRealDay(s: string): boolean {
  const day = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(day.getTime()) && day.toISOString().startsWith(s);
}

/** A real calendar day, YYYY-MM-DD. */
export const DateSchema = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/, "Use YYYY-MM-DD")
  .refine(isRealDay, "No such date");
