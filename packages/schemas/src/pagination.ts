import { z } from "zod";

export const MAX_PAGE_SIZE = 50;

/** A position in a list, `<time>|<id>`: the list makes it, the caller sends it back unchanged. */
export const CursorSchema = z
  .string()
  .max(64)
  .regex(/^[0-9T:.-]+Z\|[0-9A-HJKMNP-TV-Z]{26}$/, "Invalid cursor");

/** Keyset pagination: an opaque cursor, never an offset or a total count (both get slow on big tables). */
export const PaginationQuerySchema = z.object({
  cursor: z.string().min(1).max(200).optional(),
  limit: z.coerce.number().int().min(1).max(MAX_PAGE_SIZE).default(20),
});
export type PaginationQuery = z.infer<typeof PaginationQuerySchema>;
