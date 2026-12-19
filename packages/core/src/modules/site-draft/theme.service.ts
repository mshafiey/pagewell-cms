import { checkTheme } from "@pagewell/render";
import { type Theme, ThemeSchema, type ThemeView } from "@pagewell/schemas";
import type { Actor } from "../../actor.js";
import type { Deps } from "../../deps.js";
import { AppError } from "../../errors.js";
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

/** The theme (its files only when asked), and every issue: errors and notes (`check_theme`). */
export async function getTheme(deps: Deps, actor: Actor, withFiles: boolean): Promise<ThemeView> {
  requireEditor(actor);
  const { theme, state } = await themeNow(deps);
  if (!theme) return { state, theme: null, issues: [] };
  const issues = checkTheme(theme.files, await sectionKinds(deps));
  const files = Object.entries(theme.files).map(([name, text]) => ({ name, size: text.length }));
  return { state, theme: { name: theme.name, files, ...(withFiles && { code: theme.files }) }, issues };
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
