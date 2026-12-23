import { ChangeDetectionStrategy, Component, input } from "@angular/core";
import { Icon, type IconName } from "./icon";

export type Tint = "indigo" | "blue" | "violet" | "pink" | "amber" | "teal" | "green" | "grey";

/** A line icon in a square of a soft colour. Decorative. */
@Component({
  selector: "pw-tile",
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    "aria-hidden": "true",
    "[class]": "size()",
    "[style.background]": "'var(--tint-' + tint() + ')'",
    "[style.color]": "'var(--tint-' + tint() + '-fg)'",
  },
  styles: `
    :host {
      display: grid;
      place-items: center;
      flex-shrink: 0;
      inline-size: 2.5rem;
      block-size: 2.5rem;
      border-radius: var(--radius-lg);
    }
    :host(.small) {
      inline-size: 2rem;
      block-size: 2rem;
      border-radius: var(--radius-md);
    }
    :host(.large) {
      inline-size: 3.5rem;
      block-size: 3.5rem;
      border-radius: var(--radius-xl);
    }
    pw-icon {
      inline-size: 60%;
      block-size: 60%;
    }
  `,
  template: `<pw-icon [name]="icon()" />`,
})
export class Tile {
  readonly icon = input.required<IconName>();
  readonly tint = input<Tint>("blue");
  readonly size = input<"small" | "medium" | "large">("medium");
}
