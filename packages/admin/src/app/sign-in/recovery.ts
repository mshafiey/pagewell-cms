import { ChangeDetectionStrategy, Component, inject, signal, viewChild } from "@angular/core";
import { Router, RouterLink } from "@angular/router";
import { errorMessage } from "../core/api";
import { Auth } from "../core/auth";
import { AuthCard } from "./auth-card";
import { Captcha } from "./captcha";

/** A new password with one of the recovery codes shown at setup. A second factor is still asked after. */
@Component({
  selector: "pw-recovery",
  imports: [AuthCard, Captcha, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <pw-auth-card title="Use a recovery code" icon="user" tint="amber">
      @if (codesLeft() !== null) {
        <p role="status" class="ok">Your password is changed and you are signed in.
          You have {{ codesLeft() }} recovery codes left.</p>
        <button type="button" (click)="continue()">Continue</button>
      } @else {
        <form class="stack" (submit)="$event.preventDefault(); submit()">
          <label class="field">Username or email
            <input name="login" autocomplete="username" (input)="login.set(value($event))" />
          </label>
          <label class="field">Recovery code
            <input name="code" autocomplete="off" (input)="code.set(value($event))" />
          </label>
          <label class="field">New password
            <input name="password" type="password" autocomplete="new-password" (input)="password.set(value($event))" />
          </label>
          <pw-captcha (token)="captchaToken.set($event)" />
          <button type="submit" [disabled]="busy() || !login() || !code() || !password() || !captchaToken()">
            Set the new password
          </button>
        </form>
        <p class="muted"><a routerLink="/login">Back to sign in</a></p>
      }
      @if (error()) { <p role="alert" class="error">{{ error() }}</p> }
    </pw-auth-card>
  `,
})
export class Recovery {
  private readonly auth = inject(Auth);
  private readonly router = inject(Router);
  protected readonly login = signal("");
  protected readonly code = signal("");
  protected readonly password = signal("");
  protected readonly busy = signal(false);
  protected readonly error = signal("");
  protected readonly codesLeft = signal<number | null>(null);
  protected readonly captchaToken = signal("");
  private readonly captcha = viewChild(Captcha);

  protected value(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

  protected async submit(): Promise<void> {
    this.busy.set(true);
    this.error.set("");
    try {
      const left = await this.auth.recover(
        this.login().trim(),
        this.code().trim(),
        this.password(),
        this.captchaToken(),
      );
      // The account has a second factor: the sign-in screen asks for it.
      if (left === false) await this.router.navigateByUrl("/login");
      else this.codesLeft.set(left);
    } catch (err) {
      this.captcha()?.reset();
      this.error.set(errorMessage(err, "That code did not work."));
    } finally {
      this.busy.set(false);
    }
  }

  protected continue(): void {
    void this.router.navigateByUrl("/");
  }
}
