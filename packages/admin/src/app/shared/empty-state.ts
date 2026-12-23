import { ChangeDetectionStrategy, Component, input } from "@angular/core";
import type { IconName } from "./icon";
import { Tile, type Tint } from "./tile";

/** What a list shows while it has nothing: an icon, one line that says so, and what the person can do. */
@Component({
  selector: "pw-empty-state",
  imports: [Tile],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: grid;
      justify-items: center;
      gap: 0.25rem;
      padding-block: 3rem;
      padding-inline: 1rem;
      border: 1px dashed var(--border-strong);
      border-radius: var(--radius-xl);
      background: var(--subtle);
      text-align: center;
    }
    p {
      margin: 0;
    }
    .title {
      margin-block-start: 0.75rem;
      font-size: 1rem;
      font-weight: 600;
    }
  `,
  template: `
    <pw-tile size="large" [icon]="icon()" [tint]="tint()" />
    <p class="title">{{ title() }}</p>
    @if (hint()) { <p class="muted">{{ hint() }}</p> }
    <ng-content />
  `,
})
export class EmptyState {
  readonly title = input.required<string>();
  readonly hint = input("");
  readonly icon = input.required<IconName>();
  readonly tint = input<Tint>("blue");
}
