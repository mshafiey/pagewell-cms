import { Location } from "@angular/common";
import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal } from "@angular/core";
import { Router, RouterLink } from "@angular/router";
import type { Item, Locale, PluginScreen, PostRevision } from "@pagewell/schemas";
import { Api, errorMessage } from "../core/api";
import { localeName } from "../core/locale-name";
import type { HoldsWork } from "../core/unsaved.guard";
import type { Data } from "../forms/data-fields";
import { DataForm } from "../forms/data-form";
import { PreviewLinks } from "../preview-links/preview-links";
import { OlderVersions } from "../versions/older-versions";
import {
  findScreen,
  listScreenItems,
  listScreens,
  publishScreenItem,
  readScreenItem,
  restoreItemVersion,
  type ScreenList,
  saveScreenItem,
  screenItemPath,
  trashScreenItem,
  unpublishScreenItem,
} from "./apps.api";
import { dataFields, ITEM_STATUS, itemData, itemShareLocales } from "./screen-form";

/** What the form holds. A change makes a new object, so two of them can be compared with `===`. */
type ItemForm = { locale: string; slug: string; values: Data };
type Place = { plugin: string; name: string; id: string };

/**
 * One item of an app's content type: its language, address and the fields the app's screen lists.
 * Saving keeps a draft; visitors see it only after "Make live". A draft of a type with a public page
 * can be shown to a guest with a preview link (ADR 0041).
 */
@Component({
  selector: "pw-screen-edit",
  imports: [RouterLink, DataForm, PreviewLinks, OlderVersions],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { "(window:beforeunload)": "unsaved() && $event.preventDefault()" },
  template: `
    <p><a [routerLink]="['/apps', plugin(), name()]">← {{ screen()?.label ?? "Back" }}</a></p>
    <h1>{{ item() ? "Edit" : "Add new" }}</h1>
    @if (screen(); as screen) {
      @if (item(); as item) { <p class="muted">{{ status[item.status] }}</p> }
      <form class="stack" (submit)="$event.preventDefault(); save()" [attr.inert]="restoring() ? '' : null">
        <label class="field">Language
          <select name="locale" [value]="form().locale" (change)="edit({ locale: value($event) })">
            @for (l of locales(); track l) { <option [value]="l">{{ language(l) }}</option> }
          </select>
        </label>
        <label class="field">Address
          <input name="slug" dir="ltr" [value]="form().slug" (input)="edit({ slug: value($event) })" />
        </label>
        <pw-data-form [fields]="fields()" [value]="form().values" (changed)="edit({ values: $event })" />
        <div class="row">
          <button type="submit" [disabled]="busy()">Save draft</button>
          @if (item(); as item) {
            <button type="button" class="secondary" [disabled]="busy()" (click)="live(true)">Make live</button>
            @if (item.status !== "draft") {
              <button type="button" class="secondary" [disabled]="busy()" (click)="live(false)">Take off the site</button>
            } @else {
              <button type="button" class="secondary" [disabled]="busy()" (click)="trash(item)">Move to trash</button>
            }
          }
        </div>
      </form>
      @if (item(); as item) {
        <pw-older-versions [path]="path(item)" [updatedAt]="item.updatedAt" [about]="aboutVersions" [unsaved]="unsaved()" [busy]="busy()" (chosen)="bringBack(item, $event)" />
        @if (item.status !== "published" && shareLocales(item).length) {
          <pw-preview-links [target]="{ kind: 'item', id: item.id }" [locales]="shareLocales(item)" [mayAsk]="item.status === 'draft'" />
        }
      }
    } @else if (!error()) {
      <p class="muted">Loading…</p>
    }
    @if (notice()) { <p role="status" class="ok">{{ notice() }}</p> }
    @if (error()) { <p role="alert" class="error">{{ error() }}</p> }
  `,
})
export class ScreenEdit implements HoldsWork {
  private readonly api = inject(Api);
  private readonly location = inject(Location);
  private readonly router = inject(Router);
  readonly plugin = input.required<string>();
  readonly name = input.required<string>({ alias: "screen" });
  /** The route's `:item`: an item id, or `new`. */
  readonly itemId = input.required<string>({ alias: "item" });
  /** What the address names, a new object on each change: an answer for an earlier one comes too late. */
  private readonly place = computed(() => ({ plugin: this.plugin(), name: this.name(), id: this.itemId() }));
  protected readonly status = ITEM_STATUS;
  protected readonly screen = signal<PluginScreen | null>(null);
  protected readonly fields = computed(() => dataFields(this.screen()?.fields ?? []));
  protected readonly item = signal<Item | null>(null);
  protected readonly locales = signal<Locale[]>([]);
  /** The type's public page, when it has one: only then can a draft be shared. */
  protected readonly page = signal<ScreenList["page"]>(null);
  protected readonly form = signal<ItemForm>({ locale: "", slug: "", values: {} });
  /** Something was changed since the last save. */
  readonly unsaved = signal(false);
  protected readonly busy = signal(false);
  /** An older version is on its way: words typed now would be lost, so the form waits. */
  protected readonly restoring = signal(false);
  protected readonly aboutVersions =
    "Each is the draft as it was before a change. Bringing one back replaces the draft. Visitors see it only after you make it live.";
  protected readonly path = (item: Item) => screenItemPath(this.plugin(), this.name(), item.id);
  protected readonly notice = signal("");
  protected readonly error = signal("");
  protected readonly language = (locale: string) => localeName(locale);
  protected readonly value = (e: Event) => (e.target as HTMLInputElement).value;
  /** The languages a guest link may show this draft in: none without a public page. */
  protected readonly shareLocales = (item: Item) => itemShareLocales(this.page(), this.locales(), item);

  constructor() {
    effect(() => void this.load(this.place()));
  }

  protected edit(part: Partial<ItemForm>): void {
    this.form.update((form) => ({ ...form, ...part }));
    this.unsaved.set(true);
  }

  protected async save(): Promise<void> {
    const fields = this.screen()?.fields ?? [];
    const before = this.item();
    const sent = this.form();
    const draft = {
      ...(before && { id: before.id, baseRevision: before.updatedAt }),
      locale: sent.locale as Locale,
      slug: sent.slug.trim(),
      data: itemData(fields, sent.values),
    };
    await this.run(async (at) => {
      const saved = await saveScreenItem(this.api, at.plugin, at.name, draft);
      if (at !== this.place()) return;
      this.item.set(saved);
      // What was changed while the save ran stays on the screen and still waits to be saved.
      if (this.form() === sent) this.unsaved.set(false);
      // The address now names the item, so a reload opens it; the screen itself stays.
      if (!before) this.location.replaceState(this.router.serializeUrl(this.urlOf(at, saved.id)));
      this.notice.set("Saved as a draft. Visitors see it after you make it live.");
    }, "Could not save.");
  }

  protected async live(on: boolean): Promise<void> {
    const item = this.item();
    if (!item) return;
    const change = on ? publishScreenItem : unpublishScreenItem;
    await this.run(
      async (at) => {
        const changed = await change(this.api, at.plugin, at.name, item);
        if (at !== this.place()) return;
        this.item.set(changed);
        this.notice.set(on ? "It is live." : "It is off the site. The draft stays.");
      },
      on ? "Could not make it live." : "Could not take it off the site.",
    );
  }

  protected async bringBack(item: Item, version: PostRevision): Promise<void> {
    this.restoring.set(true);
    await this.run(async (at) => {
      const draft = await restoreItemVersion(this.api, at.plugin, at.name, item, version.id);
      if (at !== this.place()) return;
      this.show(draft);
      this.notice.set("The older version is back, as a draft.");
    }, "Could not bring back the version.");
    this.restoring.set(false);
  }

  protected async trash(item: Item): Promise<void> {
    if (this.unsaved() && !confirm("Your last changes are not saved. Move it to the trash without them?"))
      return;
    await this.run(async (at) => {
      await trashScreenItem(this.api, at.plugin, at.name, item.id);
      if (at !== this.place()) return;
      this.unsaved.set(false);
      await this.router.navigateByUrl(this.urlOf(at, "trash"));
    }, "Could not move it to the trash.");
  }

  /** Fills the form with an item as the server has it, or empties it for a new one. */
  private show(item: Item | null): void {
    this.item.set(item);
    this.form.set({
      locale: item?.locale ?? this.locales()[0] ?? "",
      slug: item?.slug ?? "",
      values: item?.data ?? {},
    });
    this.unsaved.set(false);
  }

  private urlOf(at: Place, last: string) {
    return this.router.createUrlTree(["/apps", at.plugin, at.name, last]);
  }

  private async load(at: Place): Promise<void> {
    this.screen.set(null);
    this.item.set(null);
    this.unsaved.set(false);
    this.notice.set("");
    this.error.set("");
    try {
      const [links, list] = await Promise.all([
        listScreens(this.api),
        listScreenItems(this.api, at.plugin, at.name),
      ]);
      const item = at.id === "new" ? null : await readScreenItem(this.api, at.plugin, at.name, at.id);
      if (at !== this.place()) return;
      const screen = findScreen(links, at.plugin, at.name);
      this.locales.set(list.locales);
      this.page.set(list.page);
      this.screen.set(screen);
      this.show(item);
      if (!screen) this.error.set("This app screen is not available. Is the app on?");
    } catch (err) {
      if (at === this.place()) this.error.set(errorMessage(err, "Could not load this item."));
    }
  }

  private async run(action: (at: Place) => Promise<void>, failure: string): Promise<void> {
    const at = this.place();
    this.busy.set(true);
    this.notice.set("");
    this.error.set("");
    try {
      await action(at);
    } catch (err) {
      if (at === this.place()) this.error.set(errorMessage(err, failure));
    } finally {
      this.busy.set(false);
    }
  }
}
