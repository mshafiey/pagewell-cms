import { ChangeDetectionStrategy, Component, inject } from "@angular/core";
import { RouterOutlet } from "@angular/router";
import { ColorMode } from "./core/color-mode";

@Component({
  selector: "pw-root",
  imports: [RouterOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: "<router-outlet />",
})
export class App {
  /** Light or dark from the first screen on, before anybody signs in. */
  protected readonly colors = inject(ColorMode);
}
