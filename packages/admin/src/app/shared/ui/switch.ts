import { ChangeDetectionStrategy, Component, computed, input, model } from "@angular/core";
import { FOCUS_RING, uid } from "./focus";

/** On/off switch (`role="switch"`): `<pw-switch [(checked)]="x">Label</pw-switch>`. */
@Component({
  selector: "pw-switch",
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: "inline-flex items-center gap-2" },
  template: `
    <button class="pw-press hover:brightness-95"
      type="button"
      role="switch"
      [attr.aria-checked]="checked()"
      [attr.aria-labelledby]="labelId"
      [disabled]="disabled()"
      (click)="checked.set(!checked())"
      [class]="trackClasses()"
    >
      <span
        class="pointer-events-none block size-5 rounded-full bg-surface shadow-sm transition-transform"
        [class]="checked() ? 'translate-x-5 rtl:-translate-x-5' : 'translate-x-0'"
      ></span>
    </button>
    <span [id]="labelId" class="text-sm text-fg"><ng-content /></span>
  `,
})
export class Switch {
  readonly checked = model(false);
  readonly disabled = input(false);
  protected readonly labelId = uid("switch");
  protected readonly trackClasses = computed(
    () =>
      `relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${FOCUS_RING} ${this.checked() ? "bg-primary" : "bg-border-strong"}`,
  );
}
