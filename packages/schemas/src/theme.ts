import { z } from "zod";
import { type Locale, LocaleSchema } from "./common.js";
import { PLUGIN_WORD_CHARS, PLUGIN_WORDS_MAX, PluginWordKeySchema } from "./plugin.js";

// A theme: logic-less templates, one CSS file and optional words, written by the owner's AI or by hand. The
// shape and the size caps live here; what a file may contain is checked in `@pagewell/render` (`checkTheme`).

/** Template files every theme has; `home.html` is optional (the home page uses `page.html` without it). */
export const THEME_REQUIRED_FILES = [
  "layout.html",
  "page.html",
  "post.html",
  "category.html",
  "search.html",
  "not-found.html",
  "theme.css",
] as const;
/** Room for a part per kind of section (core and plugin sections) and the frame. */
export const THEME_FILES_MAX = 100;
export const THEME_FILE_SIZE_MAX = 60_000;
/** Below the test preview's 200 KB per part, with room for the JSON around it. */
export const THEME_SIZE_MAX = 180_000;

/** The theme's own fixed texts per language (ADR 0060); its only JSON file. */
export const THEME_WORDS_FILE = "words.json";

/** `page.html`, `section-hero.html`, `theme.css`: lower case, a dash between words; or `words.json`. */
export const ThemeFileNameSchema = z
  .string()
  .regex(
    /^(?:[a-z0-9]+(?:-[a-z0-9]+)*\.(?:html|css)|words\.json)$/,
    "A file name like section-hero.html, theme.css or words.json",
  );

export const ThemeFilesSchema = z
  .record(
    ThemeFileNameSchema,
    z.string().max(THEME_FILE_SIZE_MAX, `At most ${THEME_FILE_SIZE_MAX} characters in one file`),
  )
  .refine((f) => Object.keys(f).length <= THEME_FILES_MAX, `At most ${THEME_FILES_MAX} files`)
  .refine(
    (f) => Object.values(f).reduce((n, s) => n + s.length, 0) <= THEME_SIZE_MAX,
    `At most ${THEME_SIZE_MAX} characters in all files together`,
  )
  .refine(
    (f) =>
      Object.keys(f)
        .filter((n) => n.endsWith(".css"))
        .every((n) => n === "theme.css"),
    "The CSS is theme.css only",
  );
export type ThemeFiles = z.infer<typeof ThemeFilesSchema>;

export const ThemeSchema = z.strictObject({
  /** The owner's name for the theme ("Bold tiles"). */
  name: z.string().min(1).max(80),
  files: ThemeFilesSchema,
});
export type Theme = z.infer<typeof ThemeSchema>;

/**
 * `words.json` (ADR 0060): the plugin word rules of ADR 0059 (1 to 50 plain keys, no link, load or `Html`
 * names, 1 to 200 characters), but a key needs only one language: a page in a language the key lacks
 * falls back to Pagewell's own word of that key, else has none.
 */
export const ThemeWordsSchema = z
  .record(
    PluginWordKeySchema,
    z
      .strictObject(
        Object.fromEntries(
          LocaleSchema.options.map((l) => [l, z.string().trim().min(1).max(PLUGIN_WORD_CHARS).optional()]),
        ) as Record<Locale, z.ZodOptional<z.ZodString>>,
      )
      .refine((t) => Object.values(t).some((v) => v !== undefined), "a text in at least one language"),
  )
  .refine((w) => {
    const n = Object.keys(w).length;
    return n > 0 && n <= PLUGIN_WORDS_MAX;
  }, `1 to ${PLUGIN_WORDS_MAX} words`);
export type ThemeWords = z.infer<typeof ThemeWordsSchema>;

/** A small theme fix sends only the files it changes. */
export const ThemeFileChangesSchema = z
  .record(ThemeFileNameSchema, z.string().max(THEME_FILE_SIZE_MAX).nullable())
  .refine((f) => Object.keys(f).length > 0, "At least one file")
  .describe("Only the files that change, each with its whole new text; null = take the file out");

/** One finding of `checkTheme`: an error stops Apply; a note is shown to the owner and the AI. */
export type ThemeIssue = { file: string; level: "error" | "note"; message: string; at?: number };

/** A page block of a plugin that is on, for the AI's design tools. `fields`: `name*: type, …` (`*` = required). */
export type DesignBlock = {
  kind: string;
  label: string;
  description: string;
  fields: string;
  sample: Record<string, unknown>;
  plugin: string;
  /** The fields its loader adds from published content when a page is drawn (ADR 0047); the AI does not set them. */
  adds?: string;
};

/** A theme of a plugin that is on. A person puts it in the site preview from the admin. */
export type DesignTheme = { id: string; name: string; description?: string };

/** What `get_theme` and the editor's Theme tab read: `code` only when asked; `plugins` only when there are any. */
export type ThemeView = {
  state: "draft" | "live" | "none";
  /** `words`: the theme's own words when its `words.json` is valid (ADR 0060). */
  theme: {
    name: string;
    files: { name: string; size: number }[];
    words?: ThemeWords;
    code?: ThemeFiles;
  } | null;
  issues: ThemeIssue[];
  plugins?: { blocks: DesignBlock[]; themes: DesignTheme[] };
};

/** MCP `get_theme`. */
export const McpGetThemeInputSchema = z.strictObject({
  files: z.boolean().optional().describe("Add the code of every file"),
});

/** A page of the preview: a language's home or one address below it. Which languages there are is the site's;
 *  an unknown one shows the main language. */
export const PREVIEW_PATH = /^\/[^/?#\s]{1,20}\/(?:[^/?#\s]{1,100}\/)?$/u;

/** MCP `preview_theme`. */
export const McpPreviewThemeInputSchema = z.strictObject({
  path: z
    .string()
    .max(130)
    .regex(PREVIEW_PATH, "A page address: a language and at most one more part, each ending in /")
    .optional(),
});
