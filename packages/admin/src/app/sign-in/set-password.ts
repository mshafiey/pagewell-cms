import { ChangeDetectionStrategy, Component, inject, signal } from "@angular/core";
import { Router, RouterLink } from "@angular/router";
import { problemOf } from "../core/api";
import { Attempt } from "../core/attempt";
import { Auth } from "../core/auth";
import { forgetLinkToken, linkToken } from "../core/link-token";
import { TextField } from "../forms/text-field";
import { AuthCard } from "./auth-card";
import { SignedInNote } from "./signed-in-note";

/** Opened from an invite link or a reset link: the person chooses their password and is signed in. */
@Component({
  selector: "pw-set-password",
  imports: [AuthCard, RouterLink, SignedInNote, TextField],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <pw-auth-card title="Choose your password" icon="key" tint="green">
      @if (!token) {
        <p>Open the link you were given again. Each link works once and only for some time: if it does not work, ask for
          a new one.</p>
        <p><a routerLink="/login">Back to sign in</a></p>
      } @else {
        <pw-signed-in-note />
        <form class="stack" (submit)="$event.preventDefault(); submit()">
          <pw-text-field label="New password" type="password" autocomplete="new-password" hint="Use at least 12 characters."
            [value]="password()" [problem]="problem()" (changed)="password.set($event)" />
          <button type="submit" [disabled]="attempt.busy() || !password()">Save and sign in</button>
        </form>
      }
      @if (attempt.error()) { <p role="alert" class="error">{{ attempt.error() }}</p> }
    </pw-auth-card>
  `,
})
export class SetPassword {
  private readonly auth = inject(Auth);
  private readonly router = inject(Router);
  protected readonly token = linkToken(location.hash);
  protected readonly password = signal("");
  protected readonly problem = signal("");
  protected readonly attempt = new Attempt();

  constructor() {
    forgetLinkToken(location, history);
  }

  protected submit(): Promise<boolean> {
    const token = this.token ?? "";
    this.problem.set("");
    return this.attempt.run(
      async () => {
        // An account with a second factor goes on at the sign-in screen, which asks for it.
        const signedIn = await this.auth.useLink("auth/password/set", { token, password: this.password() });
        await this.router.navigateByUrl(signedIn ? "/" : "/login");
      },
      "Could not save the password. Try again.",
      (err) => {
        this.problem.set(problemOf(err, "password"));
        if (this.problem()) this.attempt.error.set("");
      },
    );
  }
}
