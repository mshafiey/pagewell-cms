import { ChangeDetectionStrategy, Component, inject, input, type OnInit, signal } from "@angular/core";
import { Router, RouterLink } from "@angular/router";
import type { Item, Locale, PluginScreen } from "@pagewell/schemas";
import { Api, errorMessage } from "../core/api";
import { localeName } from "../core/locale-name";
import {
  findScreen,
  listScreenItems,
  listScreens,
  readScreenItem,
  saveScreenItem,
  setScreenItemLive,
} from "./apps.api";
import { type FormValues, formValues, ITEM_STATUS, itemData } from "./screen-form";

/**
 * One item of an app's content type: its language, address and the fields the app's screen lists.
 * Saving keeps a draft; visitors see it only after "Make live".
 */
@Component({
  selector: "pw-screen-edit",
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <p><a [routerLink]="['/apps', plugin(), name()]">← {{ screen()?.label ?? "Back" }}</a></p>
    <h1>{{ item() ? "Edit" : "Add new" }}</h1>
    @if (screen(); as screen) {
      @if (item(); as item) { <p class="muted">{{ status[item.status] }}</p> }
      <form class="stack" (submit)="$event.preventDefault(); save()">
        <label class="field">Language
          <select name="locale" [value]="locale()" (change)="locale.set(value($event))">
            @for (l of locales(); track l) { <option [value]="l">{{ language(l) }}</option> }
          </select>
        </label>
        <label class="field">Address
          <input name="slug" dir="ltr" [value]="slug()" (input)="slug.set(value($event))" />
        </label>
        @for (f of screen.fields; track f.key) {
          @switch (f.kind) {
            @case ("textarea") {
              <label class="field">{{ f.label }}
                <textarea [name]="f.key" rows="5" [attr.maxlength]="f.maxLength" [value]="values()[f.key]" (input)="set(f.key, value($event))"></textarea>
              </label>
            }
            @case ("checkbox") {
              <label class="field"><input type="checkbox" [name]="f.key" [checked]="values()[f.key] === true" (change)="set(f.key, checked($event))" /> {{ f.label }}</label>
            }
            @case ("choice") {
              <label class="field">{{ f.label }}
                <select [name]="f.key" [value]="values()[f.key]" (change)="set(f.key, value($event))">
                  <option value="">—</option>
                  @for (c of f.choices; track c) { <option [value]="c">{{ c }}</option> }
                </select>
              </label>
            }
            @default {
              <label class="field">{{ f.label }}
                <input [name]="f.key" [type]="f.kind === 'number' ? 'number' : 'text'" [attr.maxlength]="f.maxLength" [value]="values()[f.key]" (input)="set(f.key, value($event))" />
              </label>
            }
          }
        }
        <div class="row">
          <button type="submit" [disabled]="busy()">Save draft</button>
          @if (item(); as item) {
            <button type="button" class="secondary" [disabled]="busy()" (click)="live(true)">Make live</button>
            @if (item.status !== "draft") {
              <button type="button" class="secondary" [disabled]="busy()" (click)="live(false)">Take off the site</button>
            }
          }
        </div>
      </form>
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
  protected readonly locale = signal("");
  protected readonly slug = signal("");
  protected readonly values = signal<FormValues>({});
  protected readonly busy = signal(false);
  protected readonly notice = signal("");
  protected readonly error = signal("");
  protected readonly language = (locale: string) => localeName(locale);
  protected readonly value = (e: Event) => (e.target as HTMLInputElement).value;
  protected readonly checked = (e: Event) => (e.target as HTMLInputElement).checked;

  ngOnInit(): void {
    void this.load();
  }

  protected set(key: string, value: string | boolean): void {
    this.values.update((all) => ({ ...all, [key]: value }));
  }

  protected async save(): Promise<void> {
    const fields = this.screen()?.fields ?? [];
    const id = this.item()?.id;
    const draft = {
      ...(id && { id }),
      locale: this.locale() as Locale,
      slug: this.slug().trim(),
      data: itemData(fields, this.values()),
    };
    await this.run(async () => {
      const saved = await saveScreenItem(this.api, this.plugin(), this.name(), draft);
      this.item.set(saved);
      if (!id)
        await this.router.navigate(["/apps", this.plugin(), this.name(), saved.id], { replaceUrl: true });
      this.notice.set("Saved as a draft. Visitors see it after you make it live.");
    }, "Could not save.");
  }

  protected async live(on: boolean): Promise<void> {
    const id = this.item()?.id;
    if (!id) return;
    await this.run(
      async () => {
        this.item.set(await setScreenItemLive(this.api, this.plugin(), this.name(), id, on));
        this.notice.set(on ? "It is live." : "It is off the site. The draft stays.");
      },
      on ? "Could not make it live." : "Could not take it off the site.",
    );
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
