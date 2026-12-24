import { ChangeDetectionStrategy, Component, inject, signal, viewChild } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { RouterLink } from "@angular/router";
import { Attempt } from "../core/attempt";
import { Auth } from "../core/auth";
import { AuthCard } from "../shared/ui/auth-card";
import { Button } from "../shared/ui/button";
import { Control, FormField } from "../shared/ui/form-field";
import { Captcha } from "./captcha";

/** Asks for a reset link by email. Who has no email on the account uses a recovery code. */
@Component({
  selector: "pw-forgot",
  imports: [FormsModule, RouterLink, Button, Control, FormField, Captcha, AuthCard],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <pw-auth-card title="Forgot password?" icon="user" tint="amber">
      @if (sent()) {
        <p role="status">If that email has an account, a link to set a new password is on its way. It works once, for 15 minutes.</p>
      } @else {
        <form class="space-y-3" (ngSubmit)="submit()">
          <pw-form-field label="Email">
            <input pwInput name="email" type="email" autocomplete="username" [ngModel]="email()" (ngModelChange)="email.set($event)" />
          </pw-form-field>
          <pw-captcha (token)="token.set($event)" />
          <button pwButton type="submit" class="w-full" [disabled]="!email() || !token()" [busy]="attempt.busy()">Email me a reset link</button>
        </form>
        @if (attempt.error()) { <p role="alert" class="text-sm text-danger">{{ attempt.error() }}</p> }
        <p class="text-sm"><a routerLink="/login/recovery" class="font-medium text-primary underline">No email? Use a recovery code</a></p>
      }
      <p class="text-sm"><a routerLink="/login" class="font-medium text-primary underline">Back to sign in</a></p>
    </pw-auth-card>
  `,
})
export class Forgot {
  private readonly auth = inject(Auth);
  private readonly captcha = viewChild(Captcha);
  protected readonly email = signal("");
  protected readonly token = signal("");
  protected readonly sent = signal(false);
  protected readonly attempt = new Attempt();

  protected async submit(): Promise<void> {
    const ask = () => this.auth.requestEmail("password/forgot", this.email().trim(), this.token());
    if (await this.attempt.run(ask, "Could not send the link.")) this.sent.set(true);
    else this.captcha()?.reset();
  }
}
