import { z } from "zod";

export const MAX_PAGE_SIZE = 50;

/** Keyset pagination: an opaque cursor, never an offset or a total count (both get slow on big tables). */
export const PaginationQuerySchema = z.object({
  cursor: z.string().min(1).max(200).optional(),
  limit: z.coerce.number().int().min(1).max(MAX_PAGE_SIZE).default(20),
});
export type PaginationQuery = z.infer<typeof PaginationQuerySchema>;
