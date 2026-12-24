import { ChangeDetectionStrategy, Component, inject, signal } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { Router, RouterLink } from "@angular/router";
import { problemOf } from "../core/api";
import { Attempt } from "../core/attempt";
import { Auth } from "../core/auth";
import { forgetLinkToken, linkToken } from "../core/link-token";
import { AuthCard } from "../shared/ui/auth-card";
import { Button } from "../shared/ui/button";
import { Control, FormField } from "../shared/ui/form-field";
import { SignedInNote } from "./signed-in-note";

/** Opened from an invite link or a reset link: the person chooses their password and is signed in. */
@Component({
  selector: "pw-set-password",
  imports: [FormsModule, RouterLink, AuthCard, Button, Control, FormField, SignedInNote],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <pw-auth-card title="Choose a password" icon="key" tint="green">
      @if (!token) {
        <p>Open the link you were given again. Each link works once and only for some time: if it does not work, ask for
          a new one.</p>
        <p class="text-sm"><a routerLink="/login" class="font-medium text-primary underline">Back to sign in</a></p>
      } @else {
        <pw-signed-in-note />
        <form class="space-y-3" (ngSubmit)="submit()">
          <pw-form-field label="New password" hint="At least 12 characters. A few random words work well." [error]="problem()">
            <input pwInput name="password" type="password" autocomplete="new-password" [ngModel]="password()" (ngModelChange)="password.set($event)" />
          </pw-form-field>
          <button pwButton type="submit" class="w-full" [disabled]="!password()" [busy]="attempt.busy()">Save and sign in</button>
        </form>
      }
      @if (attempt.error()) { <p role="alert" class="text-sm text-danger">{{ attempt.error() }}</p> }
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
