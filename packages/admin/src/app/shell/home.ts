import { ChangeDetectionStrategy, Component, inject } from "@angular/core";
import { Auth } from "../core/auth";

/** The first screen after sign-in. */
@Component({
  selector: "pw-home",
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h1>Welcome, {{ auth.user()?.username }}</h1>
    <p class="muted">You are signed in to the admin of this site.</p>
  `,
})
export class Home {
  protected readonly auth = inject(Auth);
}
