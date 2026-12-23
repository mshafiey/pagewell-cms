import { ChangeDetectionStrategy, Component, inject, input, output, signal } from "@angular/core";
import { FormsModule } from "@angular/forms";
import type { ContentStatus, Post } from "@pagewell/schemas";
import { STATUS_LABELS, STATUS_TONES } from "../../shared/content";
import { RevisionList } from "../../shared/revision-list";
import { Running } from "../../shared/running";
import { shortDate } from "../../shared/short-date";
import { Badge } from "../../shared/ui/badge";
import { Button } from "../../shared/ui/button";
import { Control } from "../../shared/ui/form-field";
import { PostsStore } from "./posts.store";

/** Side panel: status, review, schedule and history. Publish / Unpublish live in the editor's top bar. */
@Component({
  selector: "pw-post-status",
  imports: [FormsModule, Badge, Button, Control, RevisionList],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: "block space-y-3" },
  template: `
    @let p = post();
    <div class="flex flex-wrap items-center gap-2">
      <pw-badge [tone]="tones[p.status]">{{ labels[p.status] }}</pw-badge>
      @if (p.status === "scheduled" && p.publishAt) {
        <span class="text-sm text-fg-muted">{{ date(p.publishAt) }}</span>
      } @else if (p.publishedAt) {
        <span class="text-sm text-fg-muted">since {{ date(p.publishedAt) }}</span>
      }
    </div>
    @if (p.status === "scheduled") {
      <button pwButton variant="secondary" size="sm" class="w-full" [busy]="running().is('draft')" (click)="move.emit('draft')">Back to draft</button>
    }
    @if (p.status !== "published") {
      @if (p.status !== "in_review") {
        <button pwButton variant="secondary" size="sm" class="w-full" [busy]="running().is('in_review')" (click)="move.emit('in_review')">Send to review</button>
      }
      <div class="space-y-2">
        <input type="datetime-local" pwInput aria-label="Publish at" [ngModel]="publishAt()" (ngModelChange)="publishAt.set($event)" />
        <button pwButton variant="secondary" size="sm" class="w-full" [disabled]="!publishAt()" [busy]="running().is('scheduled')" (click)="emitSchedule()">Schedule</button>
      </div>
    }
    <pw-revision-list [load]="loadRevisions" (restore)="restore.emit($event)" />
  `,
})
export class PostStatus {
  readonly post = input.required<Post>();
  /** The editor's running action: the button that started it shows busy. */
  readonly running = input(new Running());
  readonly move = output<ContentStatus>();
  readonly schedule = output<string>();
  readonly restore = output<string>();
  private readonly store = inject(PostsStore);
  protected readonly tones = STATUS_TONES;
  protected readonly labels = STATUS_LABELS;
  protected readonly publishAt = signal("");
  protected readonly loadRevisions = () => this.store.revisions(this.post().id);

  protected date(iso: string): string {
    return shortDate(iso);
  }

  protected emitSchedule(): void {
    this.schedule.emit(new Date(this.publishAt()).toISOString());
  }
}
