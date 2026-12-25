import { ChangeDetectionStrategy, Component, inject, signal } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { Router } from "@angular/router";
import { problemOf } from "../core/api";
import { Attempt } from "../core/attempt";
import { Auth } from "../core/auth";
import { forgetLinkToken, linkToken } from "../core/link-token";
import { AuthCard } from "../shared/ui/auth-card";
import { Button } from "../shared/ui/button";
import { Control, FormField } from "../shared/ui/form-field";
import { RecoveryCodes } from "./recovery-codes";
import { SetupLink } from "./setup-link";

/** The first owner. With the one-time setup link: the form of the account. Without it: how to get the link. */
@Component({
  selector: "pw-setup",
  imports: [FormsModule, AuthCard, Button, Control, FormField, RecoveryCodes, SetupLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <pw-auth-card title="Set up the owner account" icon="sparkle" tint="blue">
      @if (codes(); as codes) {
        <pw-recovery-codes [codes]="codes" (done)="continue()" />
      } @else if (!token) {
        <pw-setup-link />
      } @else {
        <form class="space-y-3" (ngSubmit)="submit(token)">
          <pw-form-field label="Username" hint="Letters and digits, not an email address." [error]="problem('username')">
            <input pwInput name="username" autocomplete="username" autocapitalize="none" [ngModel]="username()" (ngModelChange)="username.set($event)" />
          </pw-form-field>
          <pw-form-field label="Your name" [error]="problem('displayName')">
            <input pwInput name="displayName" autocomplete="name" [ngModel]="displayName()" (ngModelChange)="displayName.set($event)" />
          </pw-form-field>
          <pw-form-field label="Email (optional)" hint="For sign-in links and a forgotten password." [error]="problem('email')">
            <input pwInput name="email" type="email" autocomplete="email" [ngModel]="email()" (ngModelChange)="email.set($event)" />
          </pw-form-field>
          <pw-form-field label="Password" hint="At least 12 characters. A few random words work well." [error]="problem('password')">
            <input pwInput name="password" type="password" autocomplete="new-password" [ngModel]="password()" (ngModelChange)="password.set($event)" />
          </pw-form-field>
          <button pwButton type="submit" class="w-full" [disabled]="!username() || !displayName() || !password()" [busy]="attempt.busy()">
            Create the owner account
          </button>
        </form>
      }
      @if (attempt.error()) { <p role="alert" class="text-sm text-danger">{{ attempt.error() }}</p> }
    </pw-auth-card>
  `,
})
export class Setup {
  private readonly auth = inject(Auth);
  private readonly router = inject(Router);
  protected readonly token = linkToken(location.hash);
  protected readonly username = signal("");
  protected readonly displayName = signal("");
  protected readonly email = signal("");
  protected readonly password = signal("");
  protected readonly attempt = new Attempt();
  /** Why the server refused the form; each field shows its own part. */
  private readonly refusal = signal<unknown>(null);
  protected readonly codes = signal<string[] | null>(null);

  constructor() {
    forgetLinkToken(location, history);
  }

  protected problem(field: string): string {
    return problemOf(this.refusal(), field);
  }

  protected submit(token: string): Promise<boolean> {
    this.refusal.set(null);
    const email = this.email().trim();
    const input = {
      token,
      username: this.username().trim(),
      displayName: this.displayName().trim(),
      password: this.password(),
      ...(email && { email }),
    };
    return this.attempt.run(
      async () => this.codes.set(await this.auth.setup(input)),
      "Could not set up the account.",
      (err) => {
        this.refusal.set(err);
        if (["username", "displayName", "email", "password"].some((f) => this.problem(f)))
          this.attempt.error.set("");
      },
    );
  }

  protected continue(): void {
    void this.router.navigateByUrl("/");
  }
}
