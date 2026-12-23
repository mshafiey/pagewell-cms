import { DIALOG_DATA, DialogRef } from "@angular/cdk/dialog";
import { ChangeDetectionStrategy, Component, inject, signal } from "@angular/core";
import { Button } from "../../shared/ui/button";
import { DialogFrame } from "../../shared/ui/dialog";
import type { Part } from "./business-parts";

const AREA =
  "min-h-32 w-full rounded-lg border border-border bg-surface p-3 text-base text-fg focus:outline-2 focus:outline-ring";

/** Edit one part by hand. Closes with the new text, or undefined. */
@Component({
  selector: "pw-edit-part-dialog",
  imports: [Button, DialogFrame],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <pw-dialog [title]="'Edit: ' + data.part.label">
      <label class="grid gap-1.5">
        <span class="text-fg-muted">{{ data.part.hint }}</span>
        <textarea dir="auto" [class]="area" [value]="value()" (input)="value.set($any($event.target).value)" maxlength="4000"></textarea>
      </label>
      <button footer pwButton variant="secondary" (click)="ref.close()">Cancel</button>
      <button footer pwButton (click)="ref.close(value())">Save</button>
    </pw-dialog>
  `,
})
export class EditPartDialog {
  protected readonly data = inject<{ part: Part; value: string }>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<string>>(DialogRef);
  protected readonly value = signal(this.data.value);
  protected readonly area = AREA;
}

const QUICK = ["Something new to sell", "New hours", "Change how we sound"];

/** Note for my AI (design `BackToAi`): a short note with quick chips. Closes with the text, or undefined. */
@Component({
  selector: "pw-note-dialog",
  imports: [Button, DialogFrame],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <pw-dialog title="Note for my AI">
      <p class="mb-3 font-semibold">What should your AI change?</p>
      <div class="mb-3 flex flex-wrap gap-2">
        @for (q of quick; track q) {
          <button type="button" class="pw-press min-h-9 rounded-full bg-ai-soft px-3 text-sm text-ai-soft-fg hover:brightness-95" (click)="add(q)">{{ q }}</button>
        }
      </div>
      <label class="grid gap-1.5">
        <span class="text-fg-muted">Your note</span>
        <textarea dir="auto" [class]="area" [value]="text()" (input)="text.set($any($event.target).value)" maxlength="1000"
          placeholder="Oat milk is now free. On Sundays we close at 17:00."></textarea>
      </label>
      <p class="mt-3 text-fg-muted"><b>Nothing to remember.</b> The next time you open your AI app, it starts with your notes.</p>
      <button footer pwButton variant="secondary" (click)="ref.close()">Cancel</button>
      <button footer pwButton [disabled]="!text().trim()" (click)="ref.close(text().trim())">Save note for my AI</button>
    </pw-dialog>
  `,
})
export class NoteDialog {
  protected readonly ref = inject<DialogRef<string>>(DialogRef);
  protected readonly text = signal("");
  protected readonly quick = QUICK;
  protected readonly area = AREA;

  protected add(q: string): void {
    this.text.set(this.text().trim() ? `${this.text().trim()}\n${q}: ` : `${q}: `);
  }
}
