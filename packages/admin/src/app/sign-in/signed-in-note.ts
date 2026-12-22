import { ChangeDetectionStrategy, Component, inject } from "@angular/core";
import { Auth } from "../core/auth";

/** On the page of a one-time link: says whose session it would replace. Somebody may have sent a link to their own account. */
@Component({
  selector: "pw-signed-in-note",
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (auth.user(); as me) {
      <p role="note"><strong>You are signed in here as <bdi>{{ me.username }}</bdi>.</strong> If you go on, you are signed out
        and work in the account of this link. Go on only if you asked for the link yourself.</p>
    }
  `,
})
export class SignedInNote {
  protected readonly auth = inject(Auth);
}
