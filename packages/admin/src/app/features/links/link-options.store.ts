import { Injectable, inject, signal } from "@angular/core";
import { menuPageIds } from "@pagewell/core/site-check";
import type { Category, Locale, Menu, Post, Settings } from "@pagewell/schemas";
import { firstValueFrom } from "rxjs";
import { ApiClient } from "../../core/api-client";
import { DRAFT } from "../../shared/site-draft.store";
import { inSiteLanguage } from "../../shared/site-languages";
import { PagesStore } from "../pages/pages.store";
import type { Linkable, LinkOptions } from "./links.logic";

type Texts = Pick<Settings, "siteTexts">;

/** Everything a link can open, for the link picker. Posts: the newest 50; an older one by its address. */
@Injectable({ providedIn: "root" })
export class LinkOptionsStore {
  private readonly api = inject(ApiClient);
  private readonly pages = inject(PagesStore);
  readonly options = signal<LinkOptions | null>(null);
  readonly error = signal<string | null>(null);

  /** The pages a link of the main or footer menu opens, in this language (31.14 Check); null when not loaded. */
  async menuPages(locale: Locale): Promise<Set<string> | null> {
    const menu = (key: string) =>
      firstValueFrom(this.api.get<{ data: Menu | null }>(`${DRAFT}/part?key=menu:${key}:${locale}`)).then(
        (r) => r.data?.items ?? [],
      );
    // A site can have no footer menu; without the main menu nothing can be said.
    const items = await Promise.all([menu("main"), menu("footer").catch(() => [])])
      .then((all) => all.flat())
      .catch(() => null);
    if (!items) return null;
    return menuPageIds(items);
  }

  async load(): Promise<void> {
    const get = <T>(path: string) => firstValueFrom(this.api.get<T>(path));
    try {
      const [pages, posts, categories, texts] = await Promise.all([
        // The test preview's pages (31.24 S3): a page made a moment ago can be linked before it is applied.
        this.pages.inPreview(true),
        get<{ items: Post[] }>("posts?status=published&limit=50"),
        get<Category[]>("categories"),
        get<{ data: Texts }>(`${DRAFT}/part?key=texts`),
      ]);
      const text = inSiteLanguage(texts.data.siteTexts ?? []);
      this.options.set({
        items: [
          ...pages.filter((p) => !p.trashedAt).map((p) => ({ ...item("page", p), isHome: p.isHome })),
          ...posts.items.map((p) => item("post", p)),
          ...categories.map((c) => item("category", { ...c, translations: c.translations.map(named) })),
        ],
        address: text?.address ?? "",
        phone: text?.phone ?? "",
      });
      this.error.set(null);
    } catch {
      this.error.set("The pages and posts could not be loaded. Try again.");
    }
  }
}

type Content = { id: string; status?: string; translations: Linkable["texts"] };
const named = <T extends { name: string }>(t: T) => ({ ...t, title: t.name });

function item(kind: Linkable["kind"], { id, status, translations }: Content): Linkable {
  const title = inSiteLanguage(translations)?.title ?? "";
  const isDraft = status !== undefined && status !== "published";
  return {
    kind,
    id,
    name: isDraft ? `${title} (draft)` : title,
    texts: translations.map(({ locale, slug, title }) => ({ locale, slug, title })),
  };
}
