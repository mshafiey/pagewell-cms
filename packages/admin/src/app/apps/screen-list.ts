import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal } from "@angular/core";
import { RouterLink } from "@angular/router";
import type { Item, PluginScreen } from "@pagewell/schemas";
import { Api, errorMessage } from "../core/api";
import { localeName } from "../core/locale-name";
import { findScreen, listScreenItems, listScreens } from "./apps.api";
import { ITEM_STATUS, itemTitle } from "./screen-form";

type Place = { plugin: string; name: string };

/** The items of an app's content type, drawn from the screen the app declared; one opens in the form. */
@Component({
  selector: "pw-screen-list",
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    table {
      inline-size: 100%;
      border-collapse: collapse;
    }
    th,
    td {
      text-align: start;
      padding-block: 0.5rem;
      padding-inline-end: 1rem;
      border-block-end: 1px solid var(--border);
    }
  `,
  template: `
    <h1>{{ screen()?.label ?? "App screen" }}</h1>
    @if (error()) {
      <p role="alert" class="error">{{ error() }}</p>
    } @else if (items() === null) {
      <p class="muted">Loading…</p>
    } @else {
      <p class="row">
        <a [routerLink]="['/apps', plugin(), name(), 'new']">Add new</a>
        <a [routerLink]="['/apps', plugin(), name(), 'trash']">Trash</a>
      </p>
      @if (items()?.length === 0) {
        <p class="muted">Nothing here yet.</p>
      } @else {
        <table class="card">
          <thead><tr><th>Name</th><th>State</th><th>Language</th></tr></thead>
          <tbody>
            @for (item of items(); track item.id) {
              <tr>
                <td><a [routerLink]="['/apps', plugin(), name(), item.id]">{{ title(item) }}</a></td>
                <td>{{ status[item.status] }}</td>
                <td>{{ language(item.locale) }}</td>
              </tr>
            }
          </tbody>
        </table>
      }
    }
  `,
})
export class ScreenList {
  private readonly api = inject(Api);
  readonly plugin = input.required<string>();
  /** The route's `:screen`, the screen's name. */
  readonly name = input.required<string>({ alias: "screen" });
  /** What the address names, a new object on each change: an answer for an earlier one comes too late. */
  private readonly place = computed(() => ({ plugin: this.plugin(), name: this.name() }));
  protected readonly status = ITEM_STATUS;
  protected readonly screen = signal<PluginScreen | null>(null);
  protected readonly items = signal<Item[] | null>(null);
  protected readonly error = signal("");
  protected readonly language = (locale: string) => localeName(locale);

  constructor() {
    // The same component shows another app's screen when the menu changes the route.
    effect(() => void this.load(this.place()));
  }

  protected title(item: Item): string {
    return itemTitle(this.screen()?.fields ?? [], item);
  }

  private async load(at: Place): Promise<void> {
    this.items.set(null);
    this.screen.set(null);
    this.error.set("");
    try {
      const [links, list] = await Promise.all([
        listScreens(this.api),
        listScreenItems(this.api, at.plugin, at.name),
      ]);
      if (at !== this.place()) return;
      this.screen.set(findScreen(links, at.plugin, at.name));
      this.items.set(list.items);
    } catch (err) {
      if (at === this.place()) this.error.set(errorMessage(err, "Could not load this screen."));
    }
  }
}
