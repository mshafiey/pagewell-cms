import { z } from "zod";

// Structured data (schema.org JSON-LD) a plugin adds to the <head> of a live page: its own item pages
// and core posts. Data only, never code: a fixed shape of plain values, at most three levels deep and
// a few kilobytes, so a mistake cannot bloat or break the page. The renderer escapes `<`, `>` and `&`
// so no value can close the script tag.

/** The most characters one page's structured data may take as JSON. */
export const STRUCTURED_DATA_MAX_CHARS = 8000;

/** `@type` is a schema.org type name: `NewsArticle`, `VisualArtwork`. */
const TypeNameSchema = z.string().regex(/^[A-Z][A-Za-z]{1,49}$/, "Use a schema.org type name");
/** One type, or up to three that are all true: `["VisualArtwork", "Product"]`. */
const TypeSchema = z.union([TypeNameSchema, z.array(TypeNameSchema).min(1).max(3)]);
/** Property names are plain names: no `@context` or other JSON-LD keywords besides `@type`. */
const PropertyNameSchema = z.string().regex(/^(@type|[a-z][A-Za-z0-9]{0,49})$/, "Invalid property name");
/** One line or a short text; no control characters except line breaks. */
const TextSchema = z
  .string()
  .max(2000)
  .regex(/^(?:[^\p{Cc}]|\n)*$/u, "No control characters");

/** Properties whose value is an address: absolute `http(s)` addresses only. */
const ADDRESS_KEYS = new Set([
  "url",
  "image",
  "logo",
  "sameAs",
  "contentUrl",
  "thumbnailUrl",
  "embedUrl",
  "mainEntityOfPage",
]);
/** An absolute http(s) address without user info or spaces. */
const ADDRESS = /^https?:\/\/[^\s/@?#]+(?:[/?#][^\s]*)?$/;
const isAddress = (v: unknown) => typeof v !== "string" || ADDRESS.test(v);

const Scalar = z.union([TextSchema, z.number().finite(), z.boolean()]);

/** A node: `@type` and properties; an address property holds http(s) addresses only. */
const node = <V extends z.ZodType>(value: V) =>
  z
    .record(PropertyNameSchema, z.union([value, z.array(value).max(20)]))
    .refine((o) => Object.keys(o).length <= 30, "At most 30 properties")
    .refine((o) => o["@type"] === undefined || TypeSchema.safeParse(o["@type"]).success, "Invalid @type")
    .refine(
      (o) =>
        Object.entries(o).every(
          ([k, v]) => !ADDRESS_KEYS.has(k) || (Array.isArray(v) ? v.every(isAddress) : isAddress(v)),
        ),
      "Addresses must be http(s)",
    );

const Level3 = node(Scalar);
const Level2 = node(z.union([Scalar, Level3]));

/** What a plugin returns: a top node with a `@type`, nested nodes two levels below it at most. */
export const StructuredDataSchema = node(z.union([Scalar, Level2]))
  .refine((o) => o["@type"] !== undefined, "Give a @type")
  .refine((o) => JSON.stringify(o).length <= STRUCTURED_DATA_MAX_CHARS, "Structured data is too large");
export type StructuredData = { "@type": string | string[] } & Record<string, unknown>;
