import type { Page } from "@pagewell/schemas";
import { and, eq, isNull } from "drizzle-orm";
import type { Actor } from "../../actor.js";
import { pages } from "../../db/schema/index.js";
import type { Deps } from "../../deps.js";
import { AppError } from "../../errors.js";
import { requirePermission } from "../../permissions/permissions.js";
import { createPage } from "../pages/pages.service.js";
import { getSettings } from "../settings/settings.service.js";
import { HOME, starterSlug } from "./site-setup.starters.js";

/** The words of an empty front page in these languages. `end`: for a site where the plain address is taken. */
export const frontPageWords = (locales: readonly (keyof typeof HOME.t)[], end = "") =>
  locales.map((locale) => {
    const text = HOME.t[locale];
    return { locale, title: text.title, slug: `${starterSlug(text, locale)}${end}`, blocks: [] };
  });

/**
 * The front page of a site that has none (made before the setup made one, or taken away): a live page without
 * sections, so visitors see no change. With one already, that one. Its id lets the editor add the first section.
 */
export async function ensureFrontPage(deps: Deps, actor: Actor): Promise<Pick<Page, "id">> {
  requirePermission(actor, "pages:publish");
  const find = () =>
    deps.db
      .select({ id: pages.id })
      .from(pages)
      .where(and(eq(pages.isHome, true), isNull(pages.trashedAt)))
      .then(([page]) => page);
  const there = await find();
  if (there) return there;
  const { settings } = await getSettings(deps);
  const make = (end?: string) =>
    createPage(
      deps,
      actor,
      { translations: frontPageWords(settings.locales, end) },
      { publish: true, home: true },
    );
  try {
    return { id: (await make()).id };
  } catch (err) {
    if (!(err instanceof AppError) || err.code !== "conflict") throw err;
    // Somebody was faster, or another page has the address "home".
    return (await find()) ?? { id: (await make("-2")).id };
  }
}
