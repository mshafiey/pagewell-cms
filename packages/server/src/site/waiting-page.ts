import { type Actor, AppError, type Deps, getPage, requirePermission } from "@pagewell/core";
import { loadStoredSettings } from "@pagewell/core/public";
import { NO_SCRIPTS } from "@pagewell/render";
import type { Locale, WaitingPagePreview } from "@pagewell/schemas";
import { drawDraftPage } from "./guest-preview.js";

/**
 * A page that waits for approval, drawn like the page visitors will get. `asked`: the language to show;
 * left out, the first site language the page is written in. Only for someone who may approve it, as its changes.
 */
export async function drawWaitingPage(
  deps: Deps,
  actor: Actor,
  id: string,
  asked?: Locale,
): Promise<WaitingPagePreview> {
  requirePermission(actor, "pages:publish");
  const page = await getPage(deps, actor, id);
  if (page.status !== "in_review" || page.trashedAt) {
    throw new AppError("not_found", "No waiting page with this id");
  }
  const { settings } = await loadStoredSettings(deps);
  const locales = settings.locales.filter((l) => page.translations.some((t) => t.locale === l));
  const locale = asked ?? locales[0];
  const text = page.translations.find((t) => t.locale === locale);
  const draft = text && { ...text, id, isHome: page.isHome };
  const html = draft && (await drawDraftPage(deps, draft, draft.locale, settings));
  if (!html || !locale) throw new AppError("conflict", "This page has no text in this language of the site.");
  return {
    html: html.replace("<head>", `<head>${NO_SCRIPTS}`),
    locale,
    locales,
    updatedAt: page.updatedAt,
  };
}
