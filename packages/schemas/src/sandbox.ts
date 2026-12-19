import { z } from "zod";

/** The sample sites core ships: one per kind of site. */
export const PresetIdSchema = z.enum(["personal", "company"]);
export type PresetId = z.infer<typeof PresetIdSchema>;

// The sandbox: a site with no content tries a template's sample site.

/** `POST /api/admin/sandbox/start` and `/switch`: the template whose sample to load. */
export const SandboxInputSchema = z.strictObject({ preset: PresetIdSchema });

/** `GET /api/admin/sandbox` and every write's answer. */
export const SandboxViewSchema = z.object({
  active: z.boolean(),
  preset: PresetIdSchema.nullable(),
  /** True when the sandbox may start: no content on the site and no sandbox on. */
  canStart: z.boolean(),
  /** The templates that have a sample site. */
  presets: z.array(PresetIdSchema),
});
export type SandboxView = z.infer<typeof SandboxViewSchema>;
