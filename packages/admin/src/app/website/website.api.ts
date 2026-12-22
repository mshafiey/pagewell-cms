import type { Locale, Page, SiteCheckAnswer, SitePreviewHtml } from "@pagewell/schemas";
import type { Api } from "../core/api";
import { listPages } from "../pages/pages.api";

/** A change of the preview for the screen to run, what to say after it, and what to say when it fails. */
export type PreviewChange = { call: () => Promise<unknown>; done: string; failure: string };

/** One page of the site preview, drawn. `page` is an id, or "front" for the front page. */
export const readPreview = (api: Api, page: string, locale: Locale) =>
  api.get<SitePreviewHtml>(`site-draft/preview?${new URLSearchParams({ page, locale })}`);

/** What is missing in the preview, per language, as the AI's `check_website` answers it. */
export const readCheck = (api: Api) => api.get<SiteCheckAnswer>("site-draft/check");

/** `step`: the newest step the person saw; the server refuses when another came after it. */
export const undoStep = (api: Api, step: string) => api.post<void>("site-draft/undo", { step });
export const redoStep = (api: Api, step: string) => api.post<void>("site-draft/redo", { step });

/** Drops one change, or all of them without a `key`. It is a step too, so Undo brings them back. */
export const throwAway = (api: Api, key?: string) =>
  api.post<void>("site-draft/throw-away", key === undefined ? {} : { key });

/** The live part changed after this change began: the change stays and will replace the live one. */
export const keepMine = (api: Api, key: string) => api.post<void>("site-draft/keep", { key });

/** Puts the website as it was before that Apply into the preview; nothing goes live. */
export const goBack = (api: Api, applied: string) =>
  api.post<{ step: string }>("site-draft/go-back", { applied });

/** Every live page of the site. */
export async function readLivePages(api: Api): Promise<Page[]> {
  const pages: Page[] = [];
  let cursor: string | null = null;
  do {
    const list = await listPages(api, cursor);
    pages.push(...list.items);
    cursor = list.nextCursor;
  } while (cursor);
  return pages.filter((page) => page.status === "published");
}
