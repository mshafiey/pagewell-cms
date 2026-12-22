import { ChangeDetectionStrategy, Component, inject } from "@angular/core";
import { Auth } from "../core/auth";
import { SampleSite } from "../sample/sample-site";

/** The first screen after sign-in; the owner of an empty site can try a sample site here. */
@Component({
  selector: "pw-home",
  imports: [SampleSite],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h1>Welcome, {{ auth.user()?.username }}</h1>
    <p class="muted">You are signed in to the admin of this site.</p>
    @if (auth.user()?.role === "owner") { <pw-sample-site /> }
  `,
})
export class Home {
  protected readonly auth = inject(Auth);
}
