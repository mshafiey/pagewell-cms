import { ChangeDetectionStrategy, Component, inject, input, type OnInit, signal } from "@angular/core";
import { RouterLink } from "@angular/router";
import { Api, errorMessage } from "../core/api";
import {
  type Content,
  type ContentKind,
  deleteContent,
  emptyTrash,
  listTrash,
  restoreContent,
} from "./content.api";

const LIST: Record<ContentKind, string> = { posts: "Posts", pages: "Pages" };

/** The posts or the pages in the trash: put one back, or delete it for good. */
@Component({
  selector: "pw-content-trash",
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
    <p><a [routerLink]="'/' + kind()">← {{ list[kind()] }}</a></p>
    <h1>Trash</h1>
    <p class="muted">What is here is deleted for good after about 30 days.</p>
    @if (notice()) { <p role="status" class="ok">{{ notice() }}</p> }
    @if (error()) { <p role="alert" class="error">{{ error() }}</p> }
    @if (entries(); as all) {
      <ul class="card">
        @for (entry of all; track entry.id) {
          <li [attr.aria-label]="title(entry)">
            <span dir="auto">{{ title(entry) }}</span>
            <div class="row">
              <button type="button" class="secondary" [attr.aria-label]="'Put back: ' + title(entry)" [disabled]="busy()" (click)="putBack(entry)">Put back</button>
              <button type="button" class="secondary" [attr.aria-label]="'Delete for good: ' + title(entry)" [disabled]="busy()" (click)="remove(entry)">Delete for good</button>
            </div>
          </li>
        } @empty {
          <li class="muted">{{ next() ? "There is more in the trash. Press “Show more”." : "The trash is empty." }}</li>
        }
      </ul>
      <div class="row">
        @if (next()) { <button type="button" class="secondary" [disabled]="busy()" (click)="more()">Show more</button> }
        @if (all.length || next()) { <button type="button" class="secondary" [disabled]="busy()" (click)="empty()">Empty the trash</button> }
      </div>
    } @else if (!error()) {
      <p class="muted">Loading…</p>
    }
  `,
})
export class ContentTrash implements OnInit {
  private readonly api = inject(Api);
  /** Set by the route. */
  readonly kind = input.required<ContentKind>();
  protected readonly list = LIST;
  protected readonly entries = signal<Content[] | null>(null);
  protected readonly next = signal<string | null>(null);
  protected readonly busy = signal(false);
  protected readonly notice = signal("");
  protected readonly error = signal("");
  protected readonly title = (entry: Content) => entry.translations[0]?.title ?? "";

  ngOnInit(): void {
    void this.more();
  }

  protected more(): Promise<void> {
    return this.run(async () => {
      const list = await listTrash(this.api, this.kind(), this.next());
      this.entries.update((old) => [...(old ?? []), ...list.items]);
      this.next.set(list.nextCursor);
    }, "Could not load the trash.");
  }

  protected putBack(entry: Content): Promise<void> {
    return this.run(async () => {
      await restoreContent(this.api, this.kind(), entry.id);
      this.leaves(entry, `Put back: ${this.title(entry)}`);
    }, "Could not put it back.");
  }

  protected async remove(entry: Content): Promise<void> {
    if (!confirm(`Delete "${this.title(entry)}" for good? Nobody can bring it back.`)) return;
    await this.run(async () => {
      await deleteContent(this.api, this.kind(), entry.id);
      this.leaves(entry, `Deleted for good: ${this.title(entry)}`);
    }, "Could not delete it.");
  }

  protected async empty(): Promise<void> {
    if (!confirm("Delete everything in this trash for good? Nobody can bring it back.")) return;
    await this.run(async () => {
      await emptyTrash(this.api, this.kind());
      this.entries.set([]);
      this.next.set(null);
      this.notice.set("The trash is empty now.");
    }, "Could not empty the trash.");
  }

  private leaves(entry: Content, notice: string): void {
    this.entries.update((all) => all?.filter((e) => e.id !== entry.id) ?? null);
    this.notice.set(notice);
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
