import { ChangeDetectionStrategy, Component, inject, signal, viewChild } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { Router, RouterLink } from "@angular/router";
import { errorMessage } from "../core/api";
import { Auth } from "../core/auth";
import { AuthCard } from "../shared/ui/auth-card";
import { Button } from "../shared/ui/button";
import { Control, FormField } from "../shared/ui/form-field";
import { Captcha } from "./captcha";

/** A new password with one of the recovery codes shown at setup. A second factor is still asked after. */
@Component({
  selector: "pw-recovery",
  imports: [FormsModule, RouterLink, AuthCard, Button, Captcha, Control, FormField],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <pw-auth-card title="Use a recovery code" icon="user" tint="amber">
      @if (codesLeft() !== null) {
        <p role="status">Your password is changed and you are signed in.
          You have {{ codesLeft() }} recovery codes left.</p>
        <button pwButton type="button" class="w-full" (click)="continue()">Continue</button>
      } @else {
        <form class="space-y-3" (ngSubmit)="submit()">
          <pw-form-field label="Email or username">
            <input pwInput name="login" autocomplete="username" autocapitalize="none" [ngModel]="login()" (ngModelChange)="login.set($event)" />
          </pw-form-field>
          <pw-form-field label="Recovery code">
            <input pwInput name="code" autocomplete="off" [ngModel]="code()" (ngModelChange)="code.set($event)" />
          </pw-form-field>
          <pw-form-field label="New password" hint="At least 12 characters. A few random words work well.">
            <input pwInput name="password" type="password" autocomplete="new-password" [ngModel]="password()" (ngModelChange)="password.set($event)" />
          </pw-form-field>
          <pw-captcha (token)="captchaToken.set($event)" />
          <button pwButton type="submit" class="w-full" [disabled]="!login() || !code() || !password() || !captchaToken()" [busy]="busy()">
            Set the new password
          </button>
        </form>
        @if (error()) { <p role="alert" class="text-sm text-danger">{{ error() }}</p> }
        <p class="text-sm"><a routerLink="/login" class="font-medium text-primary underline">Back to sign in</a></p>
      }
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
