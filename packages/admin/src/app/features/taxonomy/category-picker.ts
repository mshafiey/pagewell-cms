import { ChangeDetectionStrategy, Component, input, output } from "@angular/core";
import { CATEGORY_COLORS, CATEGORY_ICONS } from "@pagewell/schemas";
import { Icon } from "../../shared/ui/icon";
import {
  type CategoryColor,
  type CategoryIcon,
  ICON_LABELS,
  iconName,
  SWATCH,
  tintClass,
} from "./category-style";

/** Icon and colour choice for a category. Both are optional. */
@Component({
  selector: "pw-category-picker",
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-2" role="radiogroup" aria-label="Icon">
      <p class="text-sm font-medium">Icon</p>
      <div class="flex flex-wrap gap-2">
        @for (k of icons; track k) {
          <button type="button" role="radio" [attr.aria-checked]="icon() === k" [attr.aria-label]="labels[k]"
            class="pw-press grid size-11 place-items-center rounded-xl ring-1 ring-border"
            [class]="icon() === k ? tint() + ' ring-2 ring-primary' : 'bg-surface text-fg-muted hover:bg-hover hover:text-fg'"
            (click)="iconChange.emit(icon() === k ? null : k)">
            <pw-icon [name]="iconName(k)" class="size-5" />
          </button>
        }
      </div>
    </div>
    <div class="space-y-2" role="radiogroup" aria-label="Colour">
      <p class="text-sm font-medium">Colour</p>
      <div class="flex flex-wrap gap-2">
        @for (c of colors; track c) {
          <button type="button" role="radio" [attr.aria-checked]="color() === c" [attr.aria-label]="c"
            class="pw-press size-11 rounded-full ring-1 ring-border aria-[checked=false]:hover:ring-border-strong" [class]="swatch(c) + (color() === c ? ' ring-2 ring-primary' : '')"
            (click)="colorChange.emit(color() === c ? null : c)"></button>
        }
      </div>
    </div>
  `,
})
export class CategoryPicker {
  readonly icon = input<CategoryIcon | null>(null);
  readonly color = input<CategoryColor | null>(null);
  readonly iconChange = output<CategoryIcon | null>();
  readonly colorChange = output<CategoryColor | null>();
  protected readonly icons = CATEGORY_ICONS;
  protected readonly colors = CATEGORY_COLORS;
  protected readonly labels = ICON_LABELS;
  protected readonly iconName = iconName;
  protected tint(): string {
    return tintClass(this.color());
  }
  protected swatch(c: CategoryColor): string {
    return SWATCH[c];
  }
}
