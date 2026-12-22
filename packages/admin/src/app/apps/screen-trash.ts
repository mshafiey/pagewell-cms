import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal } from "@angular/core";
import { RouterLink } from "@angular/router";
import type { Item, PluginScreen } from "@pagewell/schemas";
import { Api, errorMessage } from "../core/api";
import { deleteScreenItem, findScreen, listScreens, listScreenTrash, restoreScreenItem } from "./apps.api";
import { itemTitle } from "./screen-form";

type Place = { plugin: string; name: string };
const LOAD_FAILED = "Could not load the trash.";

/** The trash of an app's screen (ADR 0077): put an item back, or delete it for good. */
@Component({
  selector: "pw-screen-trash",
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    ul {
      list-style: none;
      padding-inline-start: 0;
    }
    li {
      padding-block: 0.5rem;
      border-block-end: 1px solid var(--border);
    }
  `,
  template: `
    <p><a [routerLink]="['/apps', plugin(), name()]">← {{ screen()?.label ?? "Back" }}</a></p>
    <h1>Trash</h1>
    <p class="muted">What is here is deleted for good after about 30 days.</p>
    @if (notice()) { <p role="status" class="ok">{{ notice() }}</p> }
    @if (error()) { <p role="alert" class="error">{{ error() }}</p> }
    @if (items(); as all) {
      <ul class="card">
        @for (item of all; track item.id) {
          <li [attr.aria-label]="title(item)">
            <span dir="auto">{{ title(item) }}</span>
            <div class="row">
              <button type="button" class="secondary" [attr.aria-label]="'Put back: ' + title(item)" [disabled]="busy()" (click)="putBack(item)">Put back</button>
              <button type="button" class="secondary" [attr.aria-label]="'Delete for good: ' + title(item)" [disabled]="busy()" (click)="remove(item)">Delete for good</button>
            </div>
          </li>
        } @empty {
          <li class="muted">The trash is empty.</li>
        }
      </ul>
    } @else if (!error()) {
      <p class="muted">Loading…</p>
    }
  `,
})
export class ScreenTrash {
  private readonly api = inject(Api);
  readonly plugin = input.required<string>();
  readonly name = input.required<string>({ alias: "screen" });
  /** What the address names, a new object on each change: an answer for an earlier one comes too late. */
  private readonly place = computed(() => ({ plugin: this.plugin(), name: this.name() }));
  protected readonly screen = signal<PluginScreen | null>(null);
  protected readonly items = signal<Item[] | null>(null);
  protected readonly busy = signal(false);
  protected readonly notice = signal("");
  protected readonly error = signal("");
  protected readonly title = (item: Item) => itemTitle(this.screen()?.fields ?? [], item);

  constructor() {
    effect(() => void this.load(this.place()));
  }

  protected putBack(item: Item): Promise<void> {
    const done = `Put back as a draft: ${this.title(item)}`;
    return this.takeOut(item, restoreScreenItem, done, "Could not put it back.");
  }

  protected async remove(item: Item): Promise<void> {
    if (!confirm(`Delete "${this.title(item)}" for good? Nobody can bring it back.`)) return;
    const done = `Deleted for good: ${this.title(item)}`;
    await this.takeOut(item, deleteScreenItem, done, "Could not delete it.");
  }

  /** The item leaves the list as soon as the server did it, also when the list cannot be read again. */
  private async takeOut(
    item: Item,
    change: typeof restoreScreenItem,
    done: string,
    failure: string,
  ): Promise<void> {
    const at = this.place();
    this.busy.set(true);
    this.notice.set("");
    this.error.set("");
    try {
      await change(this.api, at.plugin, at.name, item.id);
      if (at !== this.place()) return;
      this.items.update((all) => all?.filter((i) => i.id !== item.id) ?? null);
      this.notice.set(done);
      await this.read(at);
    } catch (err) {
      if (at === this.place()) this.error.set(errorMessage(err, failure));
    } finally {
      this.busy.set(false);
    }
  }

  private async load(at: Place): Promise<void> {
    this.items.set(null);
    this.screen.set(null);
    this.notice.set("");
    this.error.set("");
    try {
      const links = await listScreens(this.api);
      if (at !== this.place()) return;
      this.screen.set(findScreen(links, at.plugin, at.name));
    } catch (err) {
      if (at === this.place()) this.error.set(errorMessage(err, LOAD_FAILED));
      return;
    }
    await this.read(at);
  }

  /** Also after each change: the server sends the last 100, so older ones move up. */
  private async read(at: Place): Promise<void> {
    try {
      const { items } = await listScreenTrash(this.api, at.plugin, at.name);
      if (at === this.place()) this.items.set(items);
    } catch (err) {
      if (at === this.place()) this.error.set(errorMessage(err, LOAD_FAILED));
    }
  }
}
