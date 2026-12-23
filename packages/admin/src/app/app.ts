import { ChangeDetectionStrategy, Component, inject } from "@angular/core";
import { RouterOutlet } from "@angular/router";
import { ColorMode } from "./core/color-mode";
import { Toaster } from "./shared/ui/toast";

@Component({
  selector: "pw-root",
  imports: [RouterOutlet, Toaster],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<router-outlet /><pw-toaster class="pw-kit" />`,
})
export class App {
  /** Light or dark from the first screen on, before anybody signs in. */
  protected readonly colors = inject(ColorMode);
}
