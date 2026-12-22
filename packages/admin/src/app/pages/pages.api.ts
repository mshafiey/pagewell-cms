import type { Page, PageTranslation, SiteDraftPart, SiteDraftStep } from "@pagewell/schemas";
import type { Api } from "../core/api";

export type PageList = { items: Page[]; nextCursor: string | null };
/** A page as the site preview has it: the live page with the changes not applied yet. */
export type PagePart = {
  key: string;
  rev: string;
  data: { translations: PageTranslation[] };
  changed: boolean;
};
/** The site preview: what differs from the live site, and the steps that made it, newest first. */
export type SiteDraft = {
  parts: SiteDraftPart[];
  steps: SiteDraftStep[];
  /** The last times somebody applied, newest first. */
  applied: { id: string; createdAt: string }[];
  canApply: boolean;
};

export const pageKey = (id: string) => `page:${id}`;

export const listPages = (api: Api, cursor?: string | null) =>
  api.get<PageList>(`pages?limit=50${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`);

export const readPage = (api: Api, id: string) => api.get<Page>(`pages/${encodeURIComponent(id)}`);

export const readPagePart = (api: Api, id: string) =>
  api.get<PagePart>(`site-draft/part?key=${encodeURIComponent(pageKey(id))}`);

export const changeSite = (api: Api, changes: unknown[], seen: Record<string, string>) =>
  api.post<{ step: string; seen: Record<string, string> }>("site-draft/changes", { changes, seen });

export const readSiteDraft = (api: Api) => api.get<SiteDraft>("site-draft");

/** The newest step that counts: the one Undo takes back, and Apply goes up to. */
export const newestStep = (draft: Pick<SiteDraft, "steps">) => draft.steps.find((s) => !s.undone);

/** Whether this person may make the preview live, and the newest step in it (null = nothing waits). */
export async function previewState(api: Api): Promise<{ canApply: boolean; newestStep: string | null }> {
  const draft = await readSiteDraft(api);
  return { canApply: draft.canApply, newestStep: newestStep(draft)?.id ?? null };
}

/**
 * Makes every change waiting in the site preview live, up to `step`: the newest step this person saw.
 * A change somebody made after it is never applied unseen (the server refuses).
 */
export const applyPreview = (api: Api, step: string) => api.post("site-draft/apply", { step });
