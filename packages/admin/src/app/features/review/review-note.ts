import { ChangeDetectionStrategy, Component, computed, input, output, signal } from "@angular/core";
import type { ContentStatus, ReviewNote } from "@pagewell/schemas";
import { Button } from "../../shared/ui/button";
import { Card } from "../../shared/ui/card";
import { Explainer } from "../../shared/ui/explainer";
import { Control, FormField } from "../../shared/ui/form-field";

/**
 * 18.11: the review note on a post or page. While it waits for review: the sender's note (often the AI's, e.g.
 * "make this the home page") and "Send back" with a reason, which the AI reads. After: the reason it came back.
 */
@Component({
  selector: "pw-review-note",
  imports: [Button, Card, Control, Explainer, FormField],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (inReview() || note()) {
      <section pwPanel aria-label="Review" class="mb-4 flex flex-col gap-3">
        @if (inReview()) {
          <pw-explainer id="review">
            <p>Your AI (or a teammate) sent this for review. Read the note, then publish it, or send it back with a reason.</p>
            <p>The AI sees your reason the next time it opens this {{ kind() }} and can fix it.</p>
          </pw-explainer>
        }
        @if (note(); as n) {
          <div>
            <h2 class="text-sm font-semibold">{{ n.kind === "submitted" ? "Note for the reviewer" : "Sent back" }}</h2>
            <p class="whitespace-pre-line text-sm" dir="auto">{{ n.text }}</p>
            <p class="text-xs text-fg-muted">{{ n.at.slice(0, 10) }}</p>
          </div>
        }
        @if (inReview()) {
          <pw-form-field label="Reason to send it back">
            <textarea pwTextarea dir="auto" rows="2" maxlength="1000" [value]="reason()" (input)="reason.set(value($event))"></textarea>
          </pw-form-field>
          <div>
            <button pwButton variant="secondary" type="button" [disabled]="!reason().trim()" [busy]="sending()" (click)="send()">Send back</button>
          </div>
        }
      </section>
    }
  `,
})
export class ReviewNoteCard {
  readonly status = input.required<ContentStatus>();
  readonly note = input<ReviewNote | null | undefined>(null);
  readonly kind = input<"post" | "page">("post");
  /** The reason; the editor moves the item back to draft with it. */
  readonly sending = input(false);
  readonly sendBack = output<string>();

  protected readonly reason = signal("");
  protected readonly inReview = computed(() => this.status() === "in_review");

  protected value(e: Event): string {
    return (e.target as HTMLTextAreaElement).value;
  }

  protected send(): void {
    this.sendBack.emit(this.reason().trim());
    this.reason.set("");
  }
}
