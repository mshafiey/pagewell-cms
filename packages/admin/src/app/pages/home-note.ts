import { ChangeDetectionStrategy, Component, input } from "@angular/core";
import type { HomePage } from "./pages.api";

/** Says what happens to the present home page when another page takes its place. */
@Component({
  selector: "pw-home-note",
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (home(); as now) {
      <p class="muted">The home page is now “<bdi>{{ now.title }}</bdi>”. If you choose this page, that one stays live at its own address.</p>
    } @else if (home() === null) {
      <p class="muted">This site has no home page yet.</p>
    } @else {
      <p class="muted">The present home page stays live at its own address.</p>
    }
  `,
})
export class HomeNote {
  /** `null`: the site has none. `undefined`: not known (yet). */
  readonly home = input.required<HomePage | null | undefined>();
}
