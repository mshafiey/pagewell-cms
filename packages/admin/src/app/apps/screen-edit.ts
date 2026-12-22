import { ChangeDetectionStrategy, Component, inject, input, type OnInit, signal } from "@angular/core";
import { Router, RouterLink } from "@angular/router";
import type { Item, Locale, PluginScreen } from "@pagewell/schemas";
import { Api, errorMessage } from "../core/api";
import { localeName } from "../core/locale-name";
import { PreviewLinks } from "../preview-links/preview-links";
import {
  findScreen,
  listScreenItems,
  listScreens,
  publishScreenItem,
  readScreenItem,
  type ScreenList,
  saveScreenItem,
  trashScreenItem,
  unpublishScreenItem,
} from "./apps.api";
import { ScreenFields } from "./screen-fields";
import { type FormValues, formValues, ITEM_STATUS, itemData, itemShareLocales } from "./screen-form";

/**
 * One item of an app's content type: its language, address and the fields the app's screen lists.
 * Saving keeps a draft; visitors see it only after "Make live". A draft of a type with a public page
 * can be shown to a guest with a preview link (ADR 0041).
 */
@Component({
  selector: "pw-screen-edit",
  imports: [RouterLink, ScreenFields, PreviewLinks],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <p><a [routerLink]="['/apps', plugin(), name()]">← {{ screen()?.label ?? "Back" }}</a></p>
    <h1>{{ item() ? "Edit" : "Add new" }}</h1>
    @if (screen(); as screen) {
      @if (item(); as item) { <p class="muted">{{ status[item.status] }}</p> }
      <form class="stack" (submit)="$event.preventDefault(); save()">
        <label class="field">Language
          <select name="locale" [value]="locale()" (change)="locale.set(value($event)); unsaved.set(true)">
            @for (l of locales(); track l) { <option [value]="l">{{ language(l) }}</option> }
          </select>
        </label>
        <label class="field">Address
          <input name="slug" dir="ltr" [value]="slug()" (input)="slug.set(value($event)); unsaved.set(true)" />
        </label>
        <pw-screen-fields [fields]="screen.fields" [values]="values()" (changed)="set($event.key, $event.value)" />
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
        @if (item.status === "draft" && shareLocales(item).length) {
          <pw-preview-links [target]="{ kind: 'item', id: item.id }" [locales]="shareLocales(item)" />
        }
      }
    } @else if (!error()) {
      <p class="muted">Loading…</p>
    }
    @if (notice()) { <p role="status" class="ok">{{ notice() }}</p> }
    @if (error()) { <p role="alert" class="error">{{ error() }}</p> }
  `,
})
export class ScreenEdit implements OnInit {
  private readonly api = inject(Api);
  private readonly router = inject(Router);
  readonly plugin = input.required<string>();
  readonly name = input.required<string>({ alias: "screen" });
  /** The route's `:item`: an item id, or `new`. */
  readonly itemId = input.required<string>({ alias: "item" });
  protected readonly status = ITEM_STATUS;
  protected readonly screen = signal<PluginScreen | null>(null);
  protected readonly item = signal<Item | null>(null);
  protected readonly locales = signal<Locale[]>([]);
  /** The type's public page, when it has one: only then can a draft be shared. */
  protected readonly page = signal<ScreenList["page"]>(null);
  protected readonly locale = signal("");
  protected readonly slug = signal("");
  protected readonly values = signal<FormValues>({});
  /** Something was typed since the last save: the trash keeps the saved draft only. */
  protected readonly unsaved = signal(false);
  protected readonly busy = signal(false);
  protected readonly notice = signal("");
  protected readonly error = signal("");
  protected readonly language = (locale: string) => localeName(locale);
  protected readonly value = (e: Event) => (e.target as HTMLInputElement).value;
  /** The languages a guest link may show this draft in: none without a public page. */
  protected readonly shareLocales = (item: Item) => itemShareLocales(this.page(), this.locales(), item);

  ngOnInit(): void {
    void this.load();
  }

  protected set(key: string, value: string | boolean): void {
    this.values.update((all) => ({ ...all, [key]: value }));
    this.unsaved.set(true);
  }

  protected async save(): Promise<void> {
    const fields = this.screen()?.fields ?? [];
    const before = this.item();
    const values = this.values();
    const draft = {
      ...(before && { id: before.id, baseRevision: before.updatedAt }),
      locale: this.locale() as Locale,
      slug: this.slug().trim(),
      data: itemData(fields, values),
    };
    await this.run(async () => {
      const saved = await saveScreenItem(this.api, this.plugin(), this.name(), draft);
      this.item.set(saved);
      // Words typed while it was being saved are not in it.
      if (this.values() === values) this.unsaved.set(false);
      if (!before)
        await this.router.navigate(["/apps", this.plugin(), this.name(), saved.id], { replaceUrl: true });
      this.notice.set("Saved as a draft. Visitors see it after you make it live.");
    }, "Could not save.");
  }

  protected async live(on: boolean): Promise<void> {
    const item = this.item();
    if (!item) return;
    const change = on ? publishScreenItem : unpublishScreenItem;
    await this.run(
      async () => {
        this.item.set(await change(this.api, this.plugin(), this.name(), item));
        this.notice.set(on ? "It is live." : "It is off the site. The draft stays.");
      },
      on ? "Could not make it live." : "Could not take it off the site.",
    );
  }

  protected async trash(item: Item): Promise<void> {
    if (this.unsaved() && !confirm("Your last changes are not saved. Move it to the trash without them?"))
      return;
    await this.run(async () => {
      await trashScreenItem(this.api, this.plugin(), this.name(), item.id);
      await this.router.navigate(["/apps", this.plugin(), this.name(), "trash"]);
    }, "Could not move it to the trash.");
  }

  private async load(): Promise<void> {
    try {
      const [links, list] = await Promise.all([
        listScreens(this.api),
        listScreenItems(this.api, this.plugin(), this.name()),
      ]);
      const id = this.itemId();
      const item = id === "new" ? null : await readScreenItem(this.api, this.plugin(), this.name(), id);
      const screen = findScreen(links, this.plugin(), this.name());
      this.locales.set(list.locales);
      this.page.set(list.page);
      this.item.set(item);
      this.locale.set(item?.locale ?? list.locales[0] ?? "");
      this.slug.set(item?.slug ?? "");
      this.values.set(formValues(screen?.fields ?? [], item?.data));
      this.screen.set(screen);
      if (!screen) this.error.set("This app screen is not available. Is the app on?");
    } catch (err) {
      this.error.set(errorMessage(err, "Could not load this item."));
    }
  }

  private async run(action: () => Promise<void>, failure: string): Promise<void> {
    this.busy.set(true);
    this.notice.set("");
    this.error.set("");
    try {
      await action();
    } catch (err) {
      this.error.set(errorMessage(err, failure));
    } finally {
      this.busy.set(false);
    }
  }
}
