import {
  ChangeDetectionStrategy,
  Component,
  computed,
  contentChild,
  Directive,
  ElementRef,
  inject,
  input,
} from "@angular/core";
import { FOCUS_RING, uid } from "./focus";

const CONTROL = `block w-full rounded-lg border border-border-strong bg-surface px-3 text-base sm:text-sm text-fg shadow-sm placeholder:text-fg-muted disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-danger ${FOCUS_RING}`;

const BY_TAG: Record<string, string> = {
  INPUT: `${CONTROL} h-11`,
  TEXTAREA: `${CONTROL} min-h-28 py-2.5`,
  SELECT: `${CONTROL} h-11 pe-8`,
};

/**
 * Text input, textarea and native select with our look. Inside `<pw-form-field>` it gets the
 * field's id, `aria-describedby` (hint + error) and `aria-invalid` automatically.
 */
@Directive({
  selector: "input[pwInput], textarea[pwTextarea], select[pwSelect]",
  host: {
    "[class]": "classes",
    "[id]": "id()",
    "[attr.aria-describedby]": "field?.describedBy() ?? null",
    "[attr.aria-invalid]": "field?.error() ? 'true' : null",
  },
})
export class Control {
  readonly id = input<string>(uid("control"));
  protected readonly field = inject(FormField, { optional: true });
  protected readonly classes: string;

  constructor() {
    const el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    this.classes = BY_TAG[el.tagName] ?? CONTROL;
  }
}

/** Label + control + hint + error, wired for screen readers. */
@Component({
  selector: "pw-form-field",
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: "block space-y-1.5" },
  template: `
    <label [attr.for]="control()?.id()" class="block text-sm font-medium text-fg">
      {{ label() }}
      @if (required()) {
        <span class="text-danger" aria-hidden="true">*</span>
      }
    </label>
    <ng-content />
    @if (hint()) {
      <p [id]="hintId" class="text-xs text-fg-muted">{{ hint() }}</p>
    }
    @if (error()) {
      <p [id]="errorId" class="text-xs font-medium text-danger">{{ error() }}</p>
    }
  `,
})
export class FormField {
  readonly label = input.required<string>();
  readonly hint = input<string>();
  readonly error = input<string>();
  readonly required = input(false);
  protected readonly control = contentChild(Control);
  protected readonly hintId = uid("hint");
  protected readonly errorId = uid("error");

  readonly describedBy = computed(() => {
    const ids = [this.hint() ? this.hintId : "", this.error() ? this.errorId : ""].filter(Boolean);
    return ids.length ? ids.join(" ") : null;
  });
}
