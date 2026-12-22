import { ChangeDetectionStrategy, Component, inject, input, type OnInit, signal } from "@angular/core";
import { RouterLink } from "@angular/router";
import type { Item, PluginScreen } from "@pagewell/schemas";
import { Api, errorMessage } from "../core/api";
import { deleteScreenItem, findScreen, listScreens, listScreenTrash, restoreScreenItem } from "./apps.api";
import { itemTitle } from "./screen-form";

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
export class ScreenTrash implements OnInit {
  private readonly api = inject(Api);
  readonly plugin = input.required<string>();
  readonly name = input.required<string>({ alias: "screen" });
  protected readonly screen = signal<PluginScreen | null>(null);
  protected readonly items = signal<Item[] | null>(null);
  protected readonly busy = signal(false);
  protected readonly notice = signal("");
  protected readonly error = signal("");
  protected readonly title = (item: Item) => itemTitle(this.screen()?.fields ?? [], item);

  ngOnInit(): void {
    void this.run(async () => {
      this.screen.set(findScreen(await listScreens(this.api), this.plugin(), this.name()));
      await this.load();
    }, "Could not load the trash.");
  }

  protected putBack(item: Item): Promise<void> {
    return this.run(async () => {
      await restoreScreenItem(this.api, this.plugin(), this.name(), item.id);
      await this.load();
      this.notice.set(`Put back as a draft: ${this.title(item)}`);
    }, "Could not put it back.");
  }

  protected async remove(item: Item): Promise<void> {
    if (!confirm(`Delete "${this.title(item)}" for good? Nobody can bring it back.`)) return;
    await this.run(async () => {
      await deleteScreenItem(this.api, this.plugin(), this.name(), item.id);
      await this.load();
      this.notice.set(`Deleted for good: ${this.title(item)}`);
    }, "Could not delete it.");
  }

  /** Read again after each change: the server sends the last 100, so older ones move up. */
  private async load(): Promise<void> {
    this.items.set((await listScreenTrash(this.api, this.plugin(), this.name())).items);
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
