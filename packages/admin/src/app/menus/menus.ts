import { ChangeDetectionStrategy, Component, computed, inject, linkedSignal, signal } from "@angular/core";
import { RouterLink } from "@angular/router";
import type { Locale, Menu } from "@pagewell/schemas";
import { Api, ApiError } from "../core/api";
import { Attempt } from "../core/attempt";
import { localeName } from "../core/locale-name";
import { readLocales } from "../core/site-locales";
import { type HoldsWork, leaveWork } from "../core/unsaved.guard";
import { type Linkable, readLinkable } from "./link-choices";
import { type LinkProblems, MenuLink } from "./menu-link";
import { missingIn, readyRows, refusedIn } from "./menu-problems";
import {
  canGoUnder,
  findMenu,
  itemsOf,
  type MenuRow,
  madeMain,
  movedDown,
  movedUp,
  putUnder,
  rowsOf,
  without,
} from "./menu-rows";
import { listMenus, type MenuPlace, PLACES, saveMenu } from "./menus.api";

const CORRECT = "Not saved. Correct the marked links.";
const CHANGED =
  "Not saved: somebody changed this menu while you were working. Save again to put yours in place of theirs, or reload the page to see theirs.";

/** The menus of the site, one per place and language, in two levels. A save is live at once. */
@Component({
  selector: "pw-menus",
  imports: [RouterLink, MenuLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { "(window:beforeunload)": "unsaved() && $event.preventDefault()" },
  styles: `
    ol {
      list-style: none;
      margin: 0;
      padding: 0;
    }
    li.under {
      margin-inline-start: 1.5rem;
    }
    form {
      margin-block-start: 1rem;
    }
    .places .field {
      flex: 1 1 10rem;
    }
  `,
  template: `
    <p><a routerLink="/settings">← Settings</a></p>
    <h1>Menus</h1>
    <p class="muted">Visitors see a change as soon as you save. Each language has its own menu.</p>
    @if (site(); as site) {
      <div class="row places">
        <label class="field">Menu
          <select #place (change)="choose({ key: place.value, locale: at().locale }, place, at().key)">
            @for (p of places; track p.key) { <option [value]="p.key" [selected]="p.key === at().key">{{ p.name }}</option> }
          </select>
        </label>
        @if (locales().length > 1) {
          <label class="field">Language
            <select #language (change)="choose({ key: at().key, locale: $any(language.value) }, language, at().locale)">
              @for (l of locales(); track l) { <option [value]="l" [selected]="l === at().locale">{{ name(l) }}</option> }
            </select>
          </label>
        }
      </div>
      <form class="stack" (submit)="$event.preventDefault(); save()">
        <ol class="stack">
          @for (row of rows(); track $index; let i = $index) {
            <li class="card stack" [class.under]="row.under" [attr.aria-label]="'Link ' + (i + 1) + ': ' + row.label">
              <pw-menu-link [row]="row" [locale]="at().locale" [site]="site" [problems]="problems()[i] ?? {}" (changed)="set(i, $event)" />
              <div class="row">
                <button type="button" class="secondary" [disabled]="!up(rows(), i)" (click)="use(up(rows(), i))">Move up</button>
                <button type="button" class="secondary" [disabled]="!down(rows(), i)" (click)="use(down(rows(), i))">Move down</button>
                @if (row.under) {
                  <button type="button" class="secondary" (click)="use(madeMain(rows(), i))">Make it a main link</button>
                } @else if (canGoUnder(rows(), i)) {
                  <button type="button" class="secondary" (click)="use(putUnder(rows(), i))">Put it under the one above</button>
                }
                <button type="button" class="secondary" (click)="use(without(rows(), i))">Remove{{ hasUnder(i) ? " with the links under it" : "" }}</button>
              </div>
            </li>
          } @empty {
            <li class="muted">This menu is empty. Visitors do not see it.</li>
          }
        </ol>
        <div class="row">
          <button type="button" class="secondary" (click)="add()">Add a link</button>
          <button type="submit" [disabled]="attempt.busy() || !unsaved()">Save the menu</button>
        </div>
      </form>
    } @else if (!attempt.error()) {
      <p class="muted">Loading…</p>
    }
    @if (notice()) { <p role="status" class="ok">{{ notice() }}</p> }
    @if (attempt.error()) { <p role="alert" class="error">{{ attempt.error() }}</p> }
  `,
})
export class Menus implements HoldsWork {
  private readonly api = inject(Api);
  protected readonly places = PLACES;
  protected readonly site = signal<Linkable | null>(null);
  protected readonly locales = signal<Locale[]>([]);
  /** The menus as the site had them when this person last looked. */
  private readonly menus = signal<Menu[]>([]);
  /** The menu on the screen: first the top one in the main language. */
  protected readonly at = linkedSignal<MenuPlace>(() => ({
    key: PLACES[0].key,
    locale: this.locales()[0] as Locale,
  }));
  protected readonly rows = signal<MenuRow[]>([]);
  protected readonly problems = signal<Record<number, LinkProblems>>({});
  protected readonly attempt = new Attempt();
  protected readonly notice = signal("");
  private readonly stored = computed(() =>
    rowsOf(findMenu(this.menus(), this.at().key, this.at().locale)?.items ?? []),
  );
  readonly unsaved = computed(() => JSON.stringify(this.rows()) !== JSON.stringify(this.stored()));

  protected readonly name = (locale: string) => localeName(locale);
  protected readonly up = movedUp;
  protected readonly down = movedDown;
  protected readonly canGoUnder = canGoUnder;
  protected readonly putUnder = putUnder;
  protected readonly madeMain = madeMain;
  protected readonly without = without;
  protected readonly hasUnder = (i: number) => !this.rows()[i]?.under && !!this.rows()[i + 1]?.under;

  constructor() {
    void this.load();
  }

  /** Another menu; with unsaved links it asks first, and `select` goes back to `now` on a no. */
  protected choose(place: MenuPlace, select: HTMLSelectElement, now: string): void {
    if (!leaveWork(this)) {
      select.value = now;
      return;
    }
    this.at.set(place);
    this.use(this.stored());
    this.attempt.error.set("");
  }

  protected set(at: number, row: MenuRow): void {
    this.rows.update((rows) => rows.map((r, i) => (i === at ? row : r)));
    this.notice.set("");
  }

  /** The links in a new order: the marks of the old places go. */
  protected use(rows: MenuRow[] | null): void {
    if (!rows) return;
    this.rows.set(rows);
    this.problems.set({});
    this.notice.set("");
  }

  protected add(): void {
    this.use([...this.rows(), { label: "", target: { kind: "url", href: "" }, under: false }]);
  }

  protected async save(): Promise<void> {
    const typed = this.rows();
    const rows = readyRows(typed);
    this.notice.set("");
    this.problems.set(missingIn(rows));
    if (this.marked()) return;
    await this.attempt.run(
      async () => {
        const { menus, saved } = await saveMenu(this.api, this.at(), this.menus(), itemsOf(rows));
        this.menus.set(menus);
        if (!saved) return this.attempt.error.set(CHANGED);
        // Links changed while the save ran stay, still unsaved.
        if (this.rows() === typed) this.rows.set(this.stored());
        this.notice.set("Saved. Visitors see the menu now.");
      },
      "Could not save the menu. Try again.",
      (err) => {
        this.problems.set(refusedIn(rows, err instanceof ApiError ? err.fields : {}));
        this.marked();
      },
    );
  }

  /** Whether a link has a problem; then the screen says to correct it. */
  private marked(): boolean {
    const isMarked = Object.keys(this.problems()).length > 0;
    if (isMarked) this.attempt.error.set(CORRECT);
    return isMarked;
  }

  private async load(): Promise<void> {
    await this.attempt.run(async () => {
      const [locales, menus, site] = await Promise.all([
        readLocales(this.api),
        listMenus(this.api),
        readLinkable(this.api),
      ]);
      this.locales.set(locales);
      this.menus.set(menus);
      this.rows.set(this.stored());
      this.site.set(site);
    }, "Could not load the menus. Reload the page.");
  }
}
