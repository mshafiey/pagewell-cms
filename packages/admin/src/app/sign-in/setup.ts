import { ChangeDetectionStrategy, Component, inject, signal } from "@angular/core";
import { Router } from "@angular/router";
import { errorMessage } from "../core/api";
import { Auth } from "../core/auth";
import { forgetLinkToken, linkToken } from "../core/link-token";
import { AuthCard } from "./auth-card";
import { RecoveryCodes } from "./recovery-codes";

/** The first owner: opened from the one-time setup link the server prints to its operator. */
@Component({
  selector: "pw-setup",
  imports: [AuthCard, RecoveryCodes],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <pw-auth-card title="Set up the owner account" icon="sparkle" tint="blue">
      @if (codes(); as codes) {
        <pw-recovery-codes [codes]="codes" (done)="continue()" />
      } @else if (!token) {
        <p>Open the setup link the server printed when it started. The link works once, for 30 minutes.</p>
      } @else {
        <form class="stack" (submit)="$event.preventDefault(); submit()">
          <label class="field">Username
            <input name="username" autocomplete="username" (input)="username.set(value($event))" />
          </label>
          <label class="field">Your name
            <input name="displayName" autocomplete="name" (input)="displayName.set(value($event))" />
          </label>
          <label class="field">Password
            <input name="password" type="password" autocomplete="new-password" (input)="password.set(value($event))" />
          </label>
          <p class="muted">Use at least 12 characters.</p>
          <button type="submit" [disabled]="busy() || !username() || !displayName() || !password()">
            Create the owner account
          </button>
        </form>
      }
      @if (error()) { <p role="alert" class="error">{{ error() }}</p> }
    </pw-auth-card>
  `,
})
export class Setup {
  private readonly auth = inject(Auth);
  private readonly router = inject(Router);
  protected readonly token = linkToken(location.hash);
  protected readonly username = signal("");
  protected readonly displayName = signal("");
  protected readonly password = signal("");
  protected readonly busy = signal(false);
  protected readonly error = signal("");
  protected readonly codes = signal<string[] | null>(null);

  constructor() {
    forgetLinkToken(location, history);
  }

  protected value(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

  protected async submit(): Promise<void> {
    if (!this.token) return;
    this.busy.set(true);
    this.error.set("");
    try {
      const input = { token: this.token, username: this.username().trim(), password: this.password() };
      this.codes.set(await this.auth.setup({ ...input, displayName: this.displayName().trim() }));
    } catch (err) {
      this.error.set(errorMessage(err, "Could not set up the account."));
    } finally {
      this.busy.set(false);
    }
  }

  protected continue(): void {
    void this.router.navigateByUrl("/");
  }
}
