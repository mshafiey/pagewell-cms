import { computed, Injectable, inject, signal } from "@angular/core";
import type { Locale, Menu, PagePart, SiteChange } from "@pagewell/schemas";
import { firstValueFrom } from "rxjs";
import { ApiError } from "../../core/api";
import { ApiClient, apiErrorMessage } from "../../core/api-client";
import { DRAFT, SiteDraftStore } from "../../shared/site-draft.store";
import { mainLocale, siteLocales } from "../../shared/site-languages";
import { pageInLanguageChanges } from "../pages/templates";
import { EditStore } from "./edit.store";
import { fieldMessage } from "./field-message";
import { removeEverywhere } from "./menu-everywhere";
import { type NewPage, slugsIn, titleMenuKeys } from "./page-title";
import { type PartSource, partKey, partSource } from "./part-source";

/** Typing is saved when the person stops for this long, and at once when they leave the field. */
export const TYPING_MS = 1200;
const FAILED = "That was not saved. Try again.";
const PAGE_GONE = "This page is not in the test preview any more.";

export interface Loaded {
  key: string;
  rev: string;
  data: unknown;
}

/** The chosen part as it is stored, and its changes to the test preview: one at a time, in order (31.11). */
@Injectable()
export class PartEditStore {
  private readonly api = inject(ApiClient);
  private readonly draft = inject(SiteDraftStore);
  private readonly edit = inject(EditStore);

  readonly address = signal<string | null>(null);
  private readonly loaded = signal<Loaded | null>(null);
  /** The chosen page title's page when it is new in the test preview (31.24 S6). */
  private readonly newPage = signal<NewPage | null>(null);
  readonly problem = signal<string | null>(null);
  /** Words are typed on the page: drawing it again now would take them away under the person's fingers. */
  readonly onPage = signal(false);
  readonly source = computed<PartSource>(() => {
    const [address, part, preview] = [this.address(), this.loaded(), this.edit.preview()];
    if (!address || !part || !preview || part.key !== this.keyOf(address)) return {};
    const c = { preview, locale: this.edit.locale(), main: mainLocale(), newPage: this.newPage() };
    return partSource(address, part.data, c);
  });

  private queue: Promise<boolean> = Promise.resolve(true);
  /** How many saves are on their way. */
  private saving = 0;
  /** The words in the field were refused (too long, empty …) and stand there still. */
  private unsaved = false;
  /** A menu's version before and after a save made here: words typed meanwhile were made from the one before. */
  private readonly moved = new Map<string, string>();
  private waiting: {
    changes: SiteChange[];
    part: Loaded | null;
    seen: Record<string, string>;
    timer: ReturnType<typeof setTimeout>;
  } | null = null;
  /** The newest look at a part: an answer to an older one is dropped. */
  private asked = 0;

  private keyOf(address: string) {
    const preview = this.edit.preview();
    return preview ? partKey(address, preview, this.edit.locale()) : undefined;
  }

  /** The part of a newly chosen address. Typing that waits is saved first. */
  async choose(address: string | null): Promise<void> {
    void this.flush();
    this.address.set(address);
    this.unsaved = false;
    this.problem.set(null);
    await this.reload();
  }

  async reload(): Promise<void> {
    const address = this.address();
    const key = address ? this.keyOf(address) : undefined;
    const mine = ++this.asked;
    if (!key) return this.loaded.set(null);
    try {
      const [part, fresh] = await Promise.all([this.read(key), this.newPageOf(key)]);
      if (mine !== this.asked) return;
      this.newPage.set(fresh);
      this.loaded.set({ key, rev: part.rev, data: part.data });
    } catch (err: unknown) {
      if (mine === this.asked) this.problem.set(apiErrorMessage(err, FAILED));
    }
  }

  private read(key: string): Promise<Loaded> {
    return firstValueFrom(this.api.get<Loaded>(`${DRAFT}/part?key=${encodeURIComponent(key)}`));
  }

  /** A page that is new in the test preview, with its language's main menu, for its title to name (31.24 S6). */
  private async newPageOf(key: string): Promise<NewPage | null> {
    const isNew = this.draft.draft()?.parts.some((p) => p.key === key && p.state === "new");
    if (!key.startsWith("page:") || !isNew) return null;
    const locale = this.edit.locale();
    const menu = await this.read(`menu:main:${locale}`).catch(() => null);
    const slugs = slugsIn(this.edit.pages(), locale, key.slice("page:".length));
    return {
      items: (menu?.data as Menu | null)?.items ?? [],
      slugs,
      ...(menu && { menu: { key: menu.key, rev: menu.rev } }),
    };
  }

  /** Words while they are typed: saved after a pause, the newest only. */
  type(changes: SiteChange[]): void {
    if (this.waiting) clearTimeout(this.waiting.timer);
    this.unsaved = false;
    this.waiting = {
      changes,
      part: this.loaded(),
      seen: this.menusSeen(changes),
      timer: setTimeout(() => void this.flush(), TYPING_MS),
    };
  }

  /** A title can rename its menu link (31.24 S6), by its place: only in the very menu that place was read from. */
  private menusSeen(changes: SiteChange[]): Record<string, string> {
    const menu = this.newPage()?.menu;
    return menu && titleMenuKeys(changes).includes(menu.key) ? { [menu.key]: menu.rev } : {};
  }

  /** The words of the chosen part, when they can be typed on the page: plain words of the language on the screen. */
  readonly wordsAt = (address: string): string | null => {
    const words = this.address() === address ? this.source().words : undefined;
    return words && !words.doc ? words.text : null;
  };

  typeWords(text: string): void {
    const words = this.source().words;
    if (words) this.type(words.set(text));
  }

  typing(on: boolean): void {
    if (on) this.onPage.set(true);
    else void this.endOnPage();
  }

  /** The person stopped typing on the page: save, then draw the page with the new words. */
  async endOnPage(): Promise<void> {
    this.onPage.set(false);
    // Saving draws the page again; without anything to save it is drawn here.
    if (this.waiting) await this.flush();
    else await this.edit.refresh();
  }

  /** Saves the typing that waits. Call it before undo, Apply, another page or another language. False: words
   *  on the screen are not saved. */
  async flush(): Promise<boolean> {
    const waiting = this.waiting;
    if (!waiting) {
      const saved = this.saving === 0 || (await this.queue);
      return saved && !this.unsaved;
    }
    clearTimeout(waiting.timer);
    this.waiting = null;
    return this.save(waiting.changes, waiting.part, waiting.seen);
  }

  /** A change of the whole website that no chosen part holds (a template, a new or removed page), with the
   *  version of each part it touches (`keys`), read just before. */
  async saveSite(changes: SiteChange[], keys: string[] = []): Promise<boolean> {
    // Without every version nothing is sent: a change must never overwrite one it did not see.
    const seen = await Promise.all(keys.map(async (key) => [key, await this.revOf(key)])).catch(
      (err: unknown) => {
        this.problem.set(apiErrorMessage(err, FAILED));
        return null;
      },
    );
    return seen !== null && this.save(changes, { key: "", rev: "", data: null }, Object.fromEntries(seen));
  }

  /** The version of a part; "" for one the website does not have yet (a menu of a language turned on later). */
  private revOf(key: string): Promise<string> {
    return this.read(key).then(
      (p) => p.rev,
      (err: unknown) => {
        if (err instanceof ApiError && err.status === 404) return "";
        throw err;
      },
    );
  }

  /** M2 (31.24): a removed link to a page leaves the same menu of every language too, in this one step. */
  async removeMenuLink(own: SiteChange[], menu: string, page: string): Promise<boolean> {
    const others = siteLocales().filter((l) => l !== this.edit.locale());
    const read = (locale: Locale) =>
      this.read(`menu:${menu}:${locale}`).then(
        (p) => ({ locale, key: p.key, rev: p.rev, items: (p.data as Menu | null)?.items ?? [] }),
        // A language without this menu has nothing to remove.
        (err: unknown) => (err instanceof ApiError && err.status === 404 ? null : Promise.reject(err)),
      );
    const menus = await Promise.all(others.map(read)).catch((err: unknown) => {
      this.problem.set(apiErrorMessage(err, FAILED));
      return null;
    });
    if (!menus) return false;
    const { changes, seen } = removeEverywhere(menu, page, menus);
    return this.save([...own, ...changes], this.loaded(), seen);
  }

  /** 31.22: the shown page in the language on the screen, which it has no words in yet: a copy of the main
   *  language's words to type over, linked in this language's main menu (not the front page). */
  async addLanguage(): Promise<boolean> {
    const [page, locale] = [this.edit.page(), this.edit.locale()];
    const isHome = this.edit.pages().find((p) => p.id === page)?.isHome === true;
    const menu = isHome ? [] : [`menu:main:${locale}`];
    const key = `page:${page}`;
    const read = Promise.all([this.read(key), ...menu.map(async (k) => [k, await this.revOf(k)])]);
    const parts = await read.catch((err: unknown) => {
      this.problem.set(apiErrorMessage(err, FAILED));
      return null;
    });
    if (!parts) return false;
    const [part, ...seen] = parts as [Loaded, ...[string, string][]];
    const data = part.data as PagePart | null;
    if (!data) {
      this.problem.set(PAGE_GONE);
      return false;
    }
    const changes = pageInLanguageChanges(page, data.translations, { locale, main: mainLocale(), isHome });
    const saved = await this.save(changes, part, Object.fromEntries(seen));
    if (saved) await this.edit.loadPages();
    return saved;
  }

  /** One step of the test preview, with the version of the part the person saw. Then the page is drawn again. */
  save(
    changes: SiteChange[],
    chosen = this.loaded(),
    alsoSeen: Record<string, string> = this.menusSeen(changes),
  ): Promise<boolean> {
    const address = this.address();
    const run = async (): Promise<boolean> => {
      // The part the person typed in, with its newest version (an earlier save may have moved it on).
      const now = this.loaded();
      const part = now?.key === chosen?.key ? now : chosen;
      let keep = false;
      if (!part || changes.length === 0) return false;
      this.problem.set(null);
      try {
        const seen = Object.fromEntries(
          Object.entries(alsoSeen).map(([key, rev]) => [key, this.moved.get(`${key} ${rev}`) ?? rev]),
        );
        const result = await this.draft.change(changes, {
          ...seen,
          ...(part.key && { [part.key]: part.rev }),
        });
        for (const [key, rev] of Object.entries(alsoSeen)) {
          const now = result.seen[key];
          if (now) this.moved.set(`${key} ${rev}`, now);
        }
        if (address === this.address()) this.unsaved = false;
        this.loaded.update((p) => (p?.key === part.key ? { ...p, rev: result.seen[part.key] ?? p.rev } : p));
        return true;
      } catch (err: unknown) {
        const field = fieldMessage(err);
        // A text that cannot be saved stays where it was typed, with the reason.
        keep = field !== undefined;
        if (keep && address === this.address()) this.unsaved = true;
        this.problem.set(field ?? apiErrorMessage(err, FAILED));
        return false;
      } finally {
        // More typing waits: reading the part again would put older words in the field.
        const read = keep || this.waiting || this.address() === null ? null : this.reload();
        await Promise.all([this.onPage() ? null : this.edit.refresh(), read]);
      }
    };
    this.saving += 1;
    const done = this.queue.then(run).finally(() => {
      this.saving -= 1;
    });
    this.queue = done.catch(() => false);
    return done;
  }
}
