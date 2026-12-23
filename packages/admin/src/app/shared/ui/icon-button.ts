import { ChangeDetectionStrategy, Component, computed, input } from "@angular/core";
import { BUTTON_VARIANTS, type ButtonSize, type ButtonVariant } from "./button";
import { FOCUS_RING } from "./focus";

const SIZES: Record<ButtonSize, string> = { sm: "size-9", md: "size-11" };

/** Square button with only an icon. `label` is required: it becomes the accessible name. */
@Component({
  selector: "button[pwIconButton]",
  template: "<ng-content />",
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { "[class]": "classes()", "[attr.aria-label]": "label()", "[attr.title]": "label()" },
})
export class IconButton {
  readonly label = input.required<string>();
  readonly variant = input<ButtonVariant>("ghost");
  readonly size = input<ButtonSize>("md");
  protected readonly classes = computed(
    () =>
      `pw-press inline-flex shrink-0 items-center justify-center rounded-lg transition disabled:opacity-50 [&_svg]:size-5 ${FOCUS_RING} ${BUTTON_VARIANTS[this.variant()]} ${SIZES[this.size()]}`,
  );
}
