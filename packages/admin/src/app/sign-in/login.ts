import { ChangeDetectionStrategy, Component, inject, signal } from "@angular/core";
import { ActivatedRoute, Router, RouterLink } from "@angular/router";
import { errorMessage } from "../core/api";
import { Auth } from "../core/auth";
import { safeReturnUrl } from "../core/return-url";
import { AuthCard } from "./auth-card";

/** Sign in with the login name (or email) and password, then the authenticator code when the account has one. */
@Component({
  selector: "pw-login",
  imports: [AuthCard, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <pw-auth-card title="Sign in">
      @if (auth.ticket()) {
        <form class="stack" (submit)="$event.preventDefault(); sendCode()">
          <label class="field">Code from your authenticator app
            <input name="code" inputmode="numeric" autocomplete="one-time-code" (input)="code.set(value($event))" />
          </label>
          <div class="row">
            <button type="submit" [disabled]="busy() || !code()">Continue</button>
            <button type="button" class="secondary" (click)="auth.ticket.set(null)">Start over</button>
          </div>
        </form>
      } @else {
        <form class="stack" (submit)="$event.preventDefault(); signIn()">
          <label class="field">Username or email
            <input name="login" autocomplete="username" (input)="login.set(value($event))" />
          </label>
          <label class="field">Password
            <input name="password" type="password" autocomplete="current-password" (input)="password.set(value($event))" />
          </label>
          <button type="submit" [disabled]="busy() || !login() || !password()">Sign in</button>
        </form>
        <p class="muted"><a routerLink="/login/recovery">Lost your password? Use a recovery code</a></p>
      }
      @if (error()) { <p role="alert" class="error">{{ error() }}</p> }
    </pw-auth-card>
  `,
})
export class Login {
  protected readonly auth = inject(Auth);
  private readonly router = inject(Router);
  private readonly next = safeReturnUrl(inject(ActivatedRoute).snapshot.queryParamMap.get("next"));
  protected readonly login = signal("");
  protected readonly password = signal("");
  protected readonly code = signal("");
  protected readonly busy = signal(false);
  protected readonly error = signal("");

  protected value(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

  protected signIn(): Promise<void> {
    return this.run(
      () => this.auth.login(this.login().trim(), this.password()),
      "Wrong username or password.",
    );
  }

  protected sendCode(): Promise<void> {
    return this.run(() => this.auth.loginWithCode(this.code().trim()), "That code did not work.");
  }

  private async run(step: () => Promise<boolean>, failure: string): Promise<void> {
    this.busy.set(true);
    this.error.set("");
    try {
      if (await step()) await this.router.navigateByUrl(this.next ?? "/");
    } catch (err) {
      this.error.set(errorMessage(err, failure));
    } finally {
      this.busy.set(false);
    }
  }
}
