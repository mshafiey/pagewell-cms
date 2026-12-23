import { computed, Injectable, inject, signal } from "@angular/core";
import { missingIn } from "@pagewell/core/site-check";
import type { Locale, Page, SitePreviewHtml } from "@pagewell/schemas";
import { firstValueFrom } from "rxjs";
import { ApiClient, apiErrorMessage } from "../../core/api-client";
import { SiteDraftStore } from "../../shared/site-draft.store";
import { mainLocale, siteLocales } from "../../shared/site-languages";
import { PagesStore } from "../pages/pages.store";
import { FRONT_PAGE, pageName } from "./parts.logic";

/** The website's page that the editor shows, from the test preview (31.10). */
@Injectable()
export class EditStore {
  private readonly api = inject(ApiClient);
  private readonly draft = inject(SiteDraftStore);
  private readonly pagesStore = inject(PagesStore);

  readonly preview = signal<SitePreviewHtml | null>(null);
  /** The published pages, to go from one to another. */
  readonly pages = signal<Page[]>([]);
  /** "front" or a page id. */
  readonly page = signal("front");
  readonly locale = signal<Locale>(mainLocale());
  /** The page could not be shown. */
  readonly problem = signal<string | null>(null);
  /** The page is shown, but its steps (undo, Apply) are not known. */
  readonly trouble = signal<string | null>(null);
  /** 31.22: the shown page has no words in the chosen language yet (the language was turned on later). */
  readonly notInLanguage = computed(() => {
    const page = this.pages().find((p) => p.id === this.page());
    return !!page && missingIn(page.translations, this.locale());
  });
  /** The name of the shown page, for the bar. */
  readonly pageName = computed(() => {
    const preview = this.preview();
    if (preview) return pageName(preview);
    const page = this.pages().find((p) => p.id === this.page());
    return page ? this.nameOf(page) : FRONT_PAGE;
  });
  /** The shown page's address on the live website (31.24 S10). */
  readonly livePath = computed(() => {
    const page = this.pages().find((p) => p.id === this.page());
    const slug = page?.isHome ? "" : page?.translations.find((t) => t.locale === this.locale())?.slug;
    return slug ? `/${this.locale()}/${encodeURIComponent(slug)}/` : `/${this.locale()}/`;
  });
  /** The newest question to the server: an answer to an older one is dropped. */
  private asked = 0;

  /** The live pages, as the test preview has them (new, removed and changed ones included). */
  async loadPages(): Promise<void> {
    this.pages.set(await this.pagesStore.inPreview());
  }

  /** The shown page's id. A site without a front page gets an empty one first: a section needs a page to be on. */
  async pageForSections(): Promise<string | undefined> {
    const page = this.preview()?.page;
    if (page !== "front") return page;
    try {
      await firstValueFrom(this.api.post<{ id: string }>("pages/home", {}));
      await Promise.all([this.refresh(), this.loadPages()]);
    } catch (err: unknown) {
      this.trouble.set(apiErrorMessage(err, "The front page could not be made. Try again."));
      return undefined;
    }
    const made = this.preview()?.page;
    return made === "front" ? undefined : made;
  }

  async show(page: string, locale: Locale): Promise<void> {
    this.page.set(page);
    this.locale.set(locale);
    await this.refresh();
  }

  /** The page and the steps of the test preview as they are now. */
  async refresh(): Promise<void> {
    const mine = ++this.asked;
    const query = `page=${encodeURIComponent(this.page())}&locale=${this.locale()}`;
    const [preview, trouble] = await Promise.all([
      firstValueFrom(this.api.get<SitePreviewHtml>(`site-draft/preview?${query}`)).catch((err: unknown) =>
        apiErrorMessage(err, "The page could not be loaded. Try again."),
      ),
      this.draft.load().then(
        () => null,
        () => "Undo and Apply are not ready: the test preview could not be loaded. Try again.",
      ),
    ]);
    if (mine !== this.asked) return;
    const failed = typeof preview === "string";
    this.problem.set(failed ? preview : null);
    this.trouble.set(trouble);
    this.preview.set(failed ? null : preview);
  }

  nameOf(page: Page): string {
    const title = (l: Locale) => page.translations.find((t) => t.locale === l)?.title;
    return title(this.locale()) || title(mainLocale()) || page.translations[0]?.title || FRONT_PAGE;
  }

  /** The page behind a link of the website, or undefined when the editor cannot show it (a post, another site). */
  pageAt(href: string): { page: string; locale: Locale } | undefined {
    const [locale, slug, ...more] = href.split(/[?#]/)[0]?.split("/").filter(Boolean) ?? [];
    if (!href.startsWith("/") || more.length > 0) return undefined;
    // The language switcher of the website: the same page in another language.
    const other = siteLocales().find((l) => locale === "lang" && l === slug);
    if (other) return { page: this.page(), locale: other };
    const to = siteLocales().find((l) => l === locale);
    if (!to) return undefined;
    if (!slug) return { page: "front", locale: to };
    const found = this.pages().find((p) =>
      p.translations.some((t) => t.locale === to && [t.slug, encodeURIComponent(t.slug)].includes(slug)),
    );
    return found && { page: found.id, locale: to };
  }
}
