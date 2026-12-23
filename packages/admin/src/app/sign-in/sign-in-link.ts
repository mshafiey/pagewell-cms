import { ChangeDetectionStrategy, Component, inject } from "@angular/core";
import { Router, RouterLink } from "@angular/router";
import { Attempt } from "../core/attempt";
import { Auth } from "../core/auth";
import { forgetLinkToken, linkToken } from "../core/link-token";
import { AuthCard } from "./auth-card";
import { SignedInNote } from "./signed-in-note";

/**
 * Opened from a one-time sign-in link. The person presses a button, so a mail program that only looks at
 * the page does not use the link up.
 */
@Component({
  selector: "pw-sign-in-link",
  imports: [AuthCard, RouterLink, SignedInNote],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <pw-auth-card title="Sign in with your link" icon="sparkle" tint="teal">
      @if (token) {
        <pw-signed-in-note />
        <button type="button" [disabled]="attempt.busy()" (click)="signIn(token)">Sign in</button>
      } @else {
        <p>Open the link you were given again. Each link works once and only for a few minutes.</p>
      }
      @if (attempt.error()) { <p role="alert" class="error">{{ attempt.error() }}</p> }
      <p><a routerLink="/login">Sign in with your password</a></p>
    </pw-auth-card>
  `,
})
export class SignInLink {
  private readonly auth = inject(Auth);
  private readonly router = inject(Router);
  protected readonly token = linkToken(location.hash);
  protected readonly attempt = new Attempt();

  constructor() {
    forgetLinkToken(location, history);
  }

  protected signIn(token: string): Promise<boolean> {
    return this.attempt.run(async () => {
      // An account with a second factor goes on at the sign-in screen, which asks for it.
      const signedIn = await this.auth.useLink("auth/link/verify", { token });
      await this.router.navigateByUrl(signedIn ? "/" : "/login");
    }, "Could not sign in. Try again.");
  }
}
