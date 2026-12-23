import { ChangeDetectionStrategy, Component, input, model } from "@angular/core";
import { FOCUS_RING } from "./focus";

/** Native checkbox with a label: `<pw-checkbox [(checked)]="x">Label</pw-checkbox>`. */
@Component({
  selector: "pw-checkbox",
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: "inline-flex" },
  template: `
    <label class="inline-flex cursor-pointer items-center gap-2 text-sm text-fg has-disabled:cursor-not-allowed has-disabled:opacity-50">
      <input
        type="checkbox"
        class="size-4 rounded-sm border-border-strong accent-primary {{ focusRing }}"
        [checked]="checked()"
        [disabled]="disabled()"
        (change)="checked.set($any($event.target).checked)"
      />
      <ng-content />
    </label>
  `,
})
export class Checkbox {
  readonly checked = model(false);
  readonly disabled = input(false);
  protected readonly focusRing = FOCUS_RING;
}
