import { ChangeDetectionStrategy, Component, computed, input } from "@angular/core";

export type Tint =
  "indigo" | "blue" | "violet" | "pink" | "amber" | "teal" | "cyan" | "green" | "orange" | "grey";

/** Literal class names so Tailwind finds them. */
export const TINT_CLASSES: Record<Tint, string> = {
  indigo: "bg-tint-indigo text-tint-indigo-fg",
  blue: "bg-tint-blue text-tint-blue-fg",
  violet: "bg-tint-violet text-tint-violet-fg",
  pink: "bg-tint-pink text-tint-pink-fg",
  amber: "bg-tint-amber text-tint-amber-fg",
  teal: "bg-tint-teal text-tint-teal-fg",
  cyan: "bg-tint-cyan text-tint-cyan-fg",
  green: "bg-tint-green text-tint-green-fg",
  orange: "bg-tint-orange text-tint-orange-fg",
  grey: "bg-tint-grey text-tint-grey-fg",
};

const SIZES = {
  sm: "size-8 rounded-md text-base",
  md: "size-10 rounded-lg text-xl",
  lg: "size-14 rounded-xl text-3xl",
};

/** Colour icon tile with an emoji or `<pw-icon>` inside: ``. Decorative. */
@Component({
  selector: "pw-tile",
  template: "<ng-content />",
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { "[class]": "classes()", "aria-hidden": "true" },
})
export class Tile {
  readonly tint = input<Tint>("indigo");
  readonly size = input<keyof typeof SIZES>("md");
  protected readonly classes = computed(
    () =>
      `grid shrink-0 place-items-center leading-none [&_pw-icon]:size-3/5 ${SIZES[this.size()]} ${TINT_CLASSES[this.tint()]}`,
  );
}
