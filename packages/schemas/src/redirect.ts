import { z } from "zod";
import { DateTimeSchema, IdSchema, PathSchema } from "./common.js";

export const RedirectStatusSchema = z.literal([301, 302]);

// Paths the site itself owns: a redirect there would hide the API or built assets.
const RESERVED = /^\/(?:api(?:\/|$)|_)/;

// Internal targets only: an external `to` would make the site's domain an open redirect.
// Loops and chains (A → B → A) need the stored redirects, so the service checks them.
export const RedirectSchema = z.object({
  id: IdSchema,
  from: PathSchema.refine((p) => !RESERVED.test(p), "This path is reserved"),
  to: PathSchema,
  status: RedirectStatusSchema,
  createdAt: DateTimeSchema,
});
export type Redirect = z.infer<typeof RedirectSchema>;

export const CreateRedirectInputSchema = RedirectSchema.omit({ id: true, createdAt: true })
  .extend({ status: RedirectStatusSchema.default(301) })
  .refine((r) => r.from !== r.to, { message: "Redirect points to itself", path: ["to"] });
export type CreateRedirectInput = z.infer<typeof CreateRedirectInputSchema>;

export const UpdateRedirectInputSchema = RedirectSchema.pick({ to: true, status: true }).partial();
export type UpdateRedirectInput = z.infer<typeof UpdateRedirectInputSchema>;
