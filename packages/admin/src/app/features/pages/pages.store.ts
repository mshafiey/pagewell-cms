import { Injectable, inject } from "@angular/core";
import type { Page } from "@pagewell/schemas";
import { firstValueFrom } from "rxjs";
import { ApiClient } from "../../core/api-client";
import { DRAFT, SiteDraftStore } from "../../shared/site-draft.store";

interface PageList {
  items: Page[];
  nextCursor: string | null;
}

/** Every page of the website, for the editor and the link picker; pages are changed in the editor (31.16). */
@Injectable({ providedIn: "root" })
export class PagesStore {
  private readonly api = inject(ApiClient);
  private readonly draft = inject(SiteDraftStore);

  async listAll(): Promise<Page[]> {
    const all: Page[] = [];
    let cursor: string | null = null;
    do {
      const more: string = cursor ? `&cursor=${encodeURIComponent(cursor)}` : "";
      const list: PageList = await firstValueFrom(this.api.get<PageList>(`pages?limit=50${more}`));
      all.push(...list.items);
      cursor = list.nextCursor;
    } while (cursor);
    return all;
  }

  /** The pages as the test preview has them: without the removed ones, with the new ones (31.15) and the words of
   *  the changed ones (31.22). `drafts`: also the pages that are not live (the link picker offers them too). */
  async inPreview(drafts = false): Promise<Page[]> {
    const [all, { parts }] = await Promise.all([this.listAll(), this.draft.load()]);
    const gone = new Set(parts.filter((p) => p.state === "removed").map((p) => p.key));
    const kept = all.filter(
      (p) => (drafts || p.status === "published") && !p.trashedAt && !gone.has(`page:${p.id}`),
    );
    const read = (key: string) =>
      firstValueFrom(
        this.api.get<{ data: Pick<Page, "translations"> }>(`${DRAFT}/part?key=${encodeURIComponent(key)}`),
      ).then(
        (r) => ({ ...r.data, id: key.slice("page:".length) }) as Page,
        () => null,
      );
    const changed = parts.filter((p) => p.state !== "removed" && p.key.startsWith("page:"));
    const fresh = new Map(
      (await Promise.all(changed.map((p) => read(p.key)))).flatMap((p) => (p ? [[p.id, p]] : [])),
    );
    const known = kept.map((p) => ({ ...p, translations: fresh.get(p.id)?.translations ?? p.translations }));
    // A new page goes live with the link that opens it.
    const added = [...fresh.values()].filter((p) => !all.some((l) => l.id === p.id));
    return [...known, ...added.map((p) => ({ ...p, status: "published" }) as Page)];
  }
}
