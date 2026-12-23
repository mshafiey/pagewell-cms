import { ChangeDetectionStrategy, Component, input, output, signal } from "@angular/core";
import type { PostRevision } from "@pagewell/schemas";
import { shortDate } from "./short-date";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";

/**
 * "History" of a post or a page (22.2): the earlier versions, newest first, each with "Go back to this".
 * Going back keeps the current text as a new version, so it can be undone the same way.
 */
@Component({
  selector: "pw-revision-list",
  imports: [Badge, Button],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: "block space-y-2" },
  template: `
    <button pwButton variant="ghost" size="sm" type="button" [attr.aria-expanded]="open()" (click)="toggle()">History</button>
    @if (open()) {
      @if (failed()) {
        <p role="alert" class="text-sm text-danger">Could not load the history.</p>
      } @else if (revisions(); as list) {
        <p class="text-sm text-fg-muted">Each save keeps the version before it. Going back can be undone here too.</p>
        <ul class="space-y-1 text-sm" aria-label="History">
          @for (r of list; track r.id) {
            <li class="flex items-center justify-between gap-2">
              <span class="flex items-center gap-2">
                {{ date(r.createdAt) }}
                @if (r.viaAi) { <pw-badge tone="info">AI</pw-badge> }
              </span>
              <button pwButton variant="ghost" size="sm" type="button" (click)="pick(r.id)">Go back to this</button>
            </li>
          } @empty {
            <li class="text-fg-muted">No earlier versions yet.</li>
          }
        </ul>
      }
    }
  `,
})
export class RevisionList {
  /** Reads the versions; called each time the list opens. */
  readonly load = input.required<() => Promise<PostRevision[]>>();
  readonly restore = output<string>();
  protected readonly open = signal(false);
  protected readonly failed = signal(false);
  protected readonly revisions = signal<PostRevision[] | null>(null);
  protected readonly date = shortDate;

  protected async toggle(): Promise<void> {
    this.open.update((v) => !v);
    if (!this.open()) return;
    this.failed.set(false);
    try {
      this.revisions.set(await this.load()());
    } catch {
      this.failed.set(true);
    }
  }

  /** Closes the list: the next open reads it again, with the version that was just replaced. */
  protected pick(id: string): void {
    this.open.set(false);
    this.revisions.set(null);
    this.restore.emit(id);
  }
}
