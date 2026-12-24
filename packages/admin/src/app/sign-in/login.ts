import { ChangeDetectionStrategy, Component, inject, signal, viewChild } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { ActivatedRoute, Router, RouterLink } from "@angular/router";
import { errorMessage } from "../core/api";
import { Auth } from "../core/auth";
import { safeReturnUrl } from "../core/return-url";
import { SignInOptions } from "../core/sign-in-options";
import { AuthCard } from "../shared/ui/auth-card";
import { Button } from "../shared/ui/button";
import { Control, FormField } from "../shared/ui/form-field";
import { Captcha } from "./captcha";
import { TwoFactor } from "./two-factor";

/** Sign in with the password or with a link by email, then the second step when the account has one. */
@Component({
  selector: "pw-login",
  imports: [FormsModule, RouterLink, Button, Control, FormField, Captcha, TwoFactor, AuthCard],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <pw-auth-card title="Sign in" icon="user" tint="indigo">
      @if (auth.ticket()) {
        <pw-two-factor (done)="finish()" />
      } @else if (sent()) {
        <p role="status">If that email has an account, a sign-in link is on its way. It works once, for 15 minutes.</p>
      } @else {
        <form class="space-y-3" (ngSubmit)="signIn()">
          <pw-form-field label="Email or username">
            <input pwInput name="login" autocomplete="username" autocapitalize="none" [ngModel]="login()" (ngModelChange)="login.set($event)" />
          </pw-form-field>
          <pw-form-field label="Password">
            <input pwInput name="password" type="password" autocomplete="current-password" [ngModel]="password()" (ngModelChange)="password.set($event)" />
          </pw-form-field>
          <pw-captcha (token)="token.set($event)" />
          <button pwButton type="submit" class="w-full" [disabled]="action() === 'link' || !login() || !password() || !token()" [busy]="action() === 'signin'">Sign in</button>
          @if (byEmail()) {
            <button pwButton variant="secondary" type="button" class="w-full" [disabled]="action() === 'signin' || !login() || !token()" [busy]="action() === 'link'" (click)="emailLink()">
              Email me a sign-in link
            </button>
          }
        </form>
        @if (byEmail()) {
          <p class="text-sm"><a routerLink="/login/forgot" class="font-medium text-primary underline">Forgot password?</a></p>
        } @else {
          <p class="text-sm"><a routerLink="/login/recovery" class="font-medium text-primary underline">Lost your password? Use a recovery code</a></p>
        }
        @if (error()) { <p role="alert" class="text-sm text-danger">{{ error() }}</p> }
        <p class="text-sm"><a routerLink="/setup" class="font-medium text-primary underline">First time? Set up the owner account</a></p>
      }
    </pw-auth-card>
  `,
})
export class Login {
  protected readonly auth = inject(Auth);
  private readonly router = inject(Router);
  private readonly next = safeReturnUrl(inject(ActivatedRoute).snapshot.queryParamMap.get("next"));
  private readonly captcha = viewChild(Captcha);
  protected readonly login = signal("");
  protected readonly password = signal("");
  protected readonly token = signal("");
  protected readonly error = signal("");
  /** Which button started the call that runs: it shows busy, the other one is off. */
  protected readonly action = signal<"signin" | "link" | null>(null);
  protected readonly sent = signal(false);
  /** The site can send email. */
  protected readonly byEmail = signal(false);

  constructor() {
    // The bot check asks for the same options and shows the problem when they cannot be read.
    inject(SignInOptions)
      .get()
      .then(
        ({ email }) => this.byEmail.set(email),
        () => {},
      );
  }

  protected signIn(): Promise<void> {
    const signIn = async () => {
      if (await this.auth.login(this.login().trim(), this.password(), this.token())) await this.finish();
      // The second step is next. This token is spent, so "Start over" waits for a new one.
      else this.token.set("");
    };
    return this.run("signin", signIn, "Wrong email, username or password.");
  }

  protected async emailLink(): Promise<void> {
    const address = this.login().trim();
    if (!address.includes("@")) return this.error.set("Type your email address to get a link.");
    const ask = async () => {
      await this.auth.requestEmail("link", address, this.token());
      this.sent.set(true);
    };
    return this.run("link", ask, "Could not send the link.");
  }

  /** The ticket goes last: without it this screen would show the password form again before it leaves. */
  protected async finish(): Promise<void> {
    await this.router.navigateByUrl(this.next ?? "/");
    this.auth.ticket.set(null);
  }

  private async run(action: "signin" | "link", call: () => Promise<void>, failure: string): Promise<void> {
    this.action.set(action);
    this.error.set("");
    try {
      await call();
    } catch (err) {
      this.captcha()?.reset();
      this.error.set(errorMessage(err, failure));
    } finally {
      this.action.set(null);
    }
  }
}
