import { ChangeDetectionStrategy, Component, input, output } from "@angular/core";
import { Button } from "./ui/button";

/** Shown in the post and page editors when the open entry is in the trash (22.1): it cannot be saved or published. */
@Component({
  selector: "pw-trashed-note",
  imports: [Button],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section aria-label="In the trash" class="mb-4 flex flex-wrap items-center gap-3 rounded-xl bg-warning/10 p-4">
      <p class="min-w-0 flex-1 text-sm">
        <span class="block font-semibold">This {{ kind() }} is in the trash</span>
        <span class="text-fg-muted">Visitors cannot see it and it cannot be changed. Restore it to work on it again. After 30 days in the trash it is deleted for good.</span>
      </p>
      <button pwButton type="button" [busy]="busy()" (click)="restore.emit()">Restore</button>
    </section>
  `,
})
export class TrashedNote {
  readonly kind = input.required<"post" | "page">();
  readonly busy = input(false);
  readonly restore = output<void>();
}
