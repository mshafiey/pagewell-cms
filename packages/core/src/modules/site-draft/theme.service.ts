import { checkTheme, readThemeWords } from "@pagewell/render";
import { type Theme, ThemeSchema, type ThemeView, type ThemeWords } from "@pagewell/schemas";
import type { Actor } from "../../actor.js";
import type { Deps } from "../../deps.js";
import { AppError } from "../../errors.js";
import { pluginBlockNotes, readPluginDesign } from "../../plugins/design.js";
import { readBlob, signBlob } from "../auth/signed-blob.js";
import { listLivePages } from "../live/live.site.js";
import { findDraftParts } from "./draft.repo.js";
import { storedSettings } from "./parts.js";
import { requireEditor } from "./site-draft.service.js";
import { findLiveTheme } from "./theme.repo.js";

// The theme as the site preview has it, its issues, and a private link to see it with real data.

const PURPOSE = "theme-preview";
/** A preview link works for one hour: long enough to look, short enough not to travel far. */
export const THEME_PREVIEW_MS = 60 * 60 * 1000;

/** The theme draft of the site preview, else the live one. null: the site has none. */
export async function themeNow(
  deps: Deps,
): Promise<{ theme: Theme | null; state: "draft" | "live" | "none" }> {
  const [row] = await findDraftParts(deps.db, ["theme"]);
  // Checked again: a draft saved before a check was added must not reach the preview (as at Apply).
  if (row) return { theme: row.data ? ThemeSchema.parse(JSON.parse(row.data)) : null, state: "draft" };
  const live = await findLiveTheme(deps.db);
  return { theme: live, state: live ? "live" : "none" };
}

/** A site set up new whose first theme is not live yet : the public `themedPage` draws "under construction" on the same rule. */
export async function isUnderConstruction(deps: Deps): Promise<boolean> {
  const { construction } = await storedSettings(deps);
  return construction === true && (await findLiveTheme(deps.db)) === null;
}

/** The kinds of section the live pages (the home page too) use in every language: the section files a theme needs. */
async function sectionKinds(deps: Deps): Promise<string[]> {
  const { locales } = await storedSettings(deps);
  const pages = (await Promise.all(locales.map((l) => listLivePages(deps, l)))).flat();
  return [...new Set(pages.flatMap((p) => (p.blocks ?? []).map((b) => b.type)))];
}

/**
 * The theme (its files only when asked), every issue (errors and notes, `check_theme`), and the blocks and
 * themes of the plugins that are on. A plugin block the theme does not draw gets a note, not an error.
 */
/** `theme.words` for the AI: only a valid `words.json`; a bad one is an issue of `checkTheme` (ADR 0060). */
function wordsView(files: Theme["files"]): { words?: ThemeWords } {
  const read = readThemeWords(files);
  if (!("words" in read) || Object.keys(read.words).length === 0) return {};
  return { words: read.words };
}

export async function getTheme(deps: Deps, actor: Actor, withFiles: boolean): Promise<ThemeView> {
  requireEditor(actor);
  const { theme, state } = await themeNow(deps);
  const design = await readPluginDesign(deps);
  const plugins = design.blocks.length + design.themes.length > 0 ? { plugins: design } : {};
  if (!theme) return { state, theme: null, issues: [], ...plugins };
  // A plugin block has the plugin's template: its own note says so instead of "shows nothing".
  const pluginKinds = new Set(design.blocks.map((b) => b.kind));
  const kinds = (await sectionKinds(deps)).filter((k) => !pluginKinds.has(k));
  const issues = [...checkTheme(theme.files, kinds), ...pluginBlockNotes(theme.files, design.blocks)];
  const files = Object.entries(theme.files).map(([name, text]) => ({ name, size: text.length }));
  const view = {
    name: theme.name,
    files,
    ...wordsView(theme.files),
    ...(withFiles && { code: theme.files }),
  };
  return { state, theme: view, issues, ...plugins };
}

/** A private link for one page of the site drawn with the theme draft. The token is the only key. */
export async function themePreviewToken(deps: Deps, actor: Actor, secret: string, path: string) {
  requireEditor(actor);
  const { theme } = await themeNow(deps);
  if (theme === null) throw new AppError("not_found", "There is no theme to preview yet");
  const exp = new Date(Date.parse(deps.clock.now()) + THEME_PREVIEW_MS).toISOString();
  return { token: await signBlob(secret, PURPOSE, { p: path, exp }), expiresAt: exp, theme };
}

/** The page of a preview token, or null when it is not ours or has run out. */
export async function readThemePreviewToken(deps: Deps, secret: string, token: string) {
  const claims = await readBlob<{ p: string; exp: string }>(secret, PURPOSE, token);
  if (!claims || Date.parse(claims.exp) <= Date.parse(deps.clock.now())) return null;
  return { path: claims.p, theme: (await themeNow(deps)).theme };
}
