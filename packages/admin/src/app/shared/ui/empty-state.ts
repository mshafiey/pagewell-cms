import { ChangeDetectionStrategy, Component, input } from "@angular/core";
import { Icon, type IconName } from "./icon";
import { Tile, type Tint } from "./tile";

/**
 * Shown when a list has nothing yet: a colour line-icon tile, title, text, action buttons.
 * `<pw-empty-state title="No posts yet" icon="pen" tint="violet"><button pwButton>New post</button></pw-empty-state>`
 */
@Component({
  selector: "pw-empty-state",
  imports: [Icon, Tile],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class:
      "flex flex-col items-center rounded-xl border border-dashed border-border-strong bg-subtle px-4 py-10 text-center sm:px-6 sm:py-12",
  },
  template: `
    <pw-tile [tint]="tint()" size="lg" class="mb-4"><pw-icon [name]="icon()" /></pw-tile>
    <h3 class="text-base font-semibold text-fg">{{ title() }}</h3>
    @if (description()) {
      <p class="mt-1 max-w-sm text-sm text-fg-muted">{{ description() }}</p>
    }
    <div class="mt-5 flex flex-wrap justify-center gap-2 empty:hidden"><ng-content /></div>
  `,
})
export class EmptyState {
  readonly title = input.required<string>();
  readonly description = input<string>();
  readonly icon = input<IconName>("file");
  readonly tint = input<Tint>("indigo");
}
