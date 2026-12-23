import { ChangeDetectionStrategy, Component, inject, signal, viewChild } from "@angular/core";
import { ActivatedRoute, Router, RouterLink } from "@angular/router";
import { Api, errorMessage } from "../core/api";
import { Auth } from "../core/auth";
import { askPasskey } from "../core/passkeys";
import { safeReturnUrl } from "../core/return-url";
import { AuthCard } from "./auth-card";
import { Captcha } from "./captcha";

/** Sign in with the login name (or email) and password, then the authenticator code or the passkey when the account has one. */
@Component({
  selector: "pw-login",
  imports: [AuthCard, Captcha, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <pw-auth-card title="Sign in" icon="user" tint="indigo">
      @if (auth.ticket()) {
        @if (auth.methods().includes("passkey")) {
          <button type="button" [disabled]="busy()" (click)="usePasskey()">Use your passkey</button>
        }
        @if (auth.methods().includes("totp")) {
          <form class="stack" (submit)="$event.preventDefault(); sendCode()">
            <label class="field">Code from your authenticator app
              <input name="code" autocomplete="one-time-code" (input)="code.set(value($event))" />
            </label>
            <p class="muted">Lost your phone? Type one of your backup codes.</p>
            <button type="submit" [disabled]="busy() || !code()">Continue</button>
          </form>
        }
        <button type="button" class="secondary" (click)="auth.ticket.set(null)">Start over</button>
      } @else {
        <form class="stack" (submit)="$event.preventDefault(); signIn()">
          <label class="field">Username or email
            <input name="login" autocomplete="username" (input)="login.set(value($event))" />
          </label>
          <label class="field">Password
            <input name="password" type="password" autocomplete="current-password" (input)="password.set(value($event))" />
          </label>
          <pw-captcha (token)="captchaToken.set($event)" />
          <button type="submit" [disabled]="busy() || !login() || !password() || !captchaToken()">Sign in</button>
        </form>
        <p class="muted"><a routerLink="/login/recovery">Lost your password? Use a recovery code</a></p>
      }
      @if (error()) { <p role="alert" class="error">{{ error() }}</p> }
    </pw-auth-card>
  `,
})
export class Login {
  protected readonly auth = inject(Auth);
  private readonly api = inject(Api);
  private readonly router = inject(Router);
  private readonly next = safeReturnUrl(inject(ActivatedRoute).snapshot.queryParamMap.get("next"));
  protected readonly login = signal("");
  protected readonly password = signal("");
  protected readonly code = signal("");
  protected readonly busy = signal(false);
  protected readonly error = signal("");
  protected readonly captchaToken = signal("");
  private readonly captcha = viewChild(Captcha);

  protected value(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

  protected signIn(): Promise<void> {
    return this.run(
      () => this.auth.login(this.login().trim(), this.password(), this.captchaToken()),
      "Wrong username or password.",
    );
  }

  protected sendCode(): Promise<void> {
    return this.run(
      () => this.auth.secondFactor("auth/totp/login", { code: this.code().trim() }),
      "That code did not work.",
    );
  }

  protected usePasskey(): Promise<void> {
    const prove = async () => {
      const proof = await askPasskey(this.api, this.auth.ticket());
      return this.auth.secondFactor("auth/passkey/login/verify", proof);
    };
    return this.run(prove, "The passkey did not work. Try again.");
  }

  private async run(step: () => Promise<boolean>, failure: string): Promise<void> {
    this.busy.set(true);
    this.error.set("");
    try {
      if (await step()) await this.router.navigateByUrl(this.next ?? "/");
      // The second factor is next; its token is spent, so "Start over" waits for a new one.
      else this.captchaToken.set("");
    } catch (err) {
      this.captcha()?.reset();
      this.error.set(errorMessage(err, failure));
    } finally {
      this.busy.set(false);
    }
  }
}
