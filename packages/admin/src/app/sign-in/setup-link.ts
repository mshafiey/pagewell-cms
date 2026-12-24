import { ChangeDetectionStrategy, Component, inject, signal, viewChild } from "@angular/core";
import { RouterLink } from "@angular/router";
import { Attempt } from "../core/attempt";
import { Auth } from "../core/auth";
import { SignInOptions } from "../core/sign-in-options";
import { Button } from "../shared/ui/button";
import { Captcha } from "./captcha";

/** How the first owner gets the setup link: by email to the address in the site's settings (never typed here), or printed. */
@Component({
  selector: "pw-setup-link",
  imports: [RouterLink, Button, Captcha],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: "block space-y-4" },
  template: `
    @if (sent()) {
      <p role="status">If this site has no owner yet, a setup link is on its way to the owner's email. It works once, for 30 minutes.</p>
    } @else if (byEmail()) {
      <p class="text-sm text-fg-muted">We email a link to the owner address set up for this site. Open it to choose a password.</p>
      <pw-captcha (token)="token.set($event)" />
      <button pwButton type="button" class="w-full" [disabled]="!token()" [busy]="attempt.busy()" (click)="submit()">Send me the setup link</button>
      @if (attempt.error()) { <p role="alert" class="text-sm text-danger">{{ attempt.error() }}</p> }
    } @else {
      <p class="text-sm text-fg-muted">Open the setup link the server printed when it started. The link works once, for 30 minutes.</p>
    }
    <p class="text-sm"><a routerLink="/login" class="font-medium text-primary underline">Back to sign in</a></p>
  `,
})
export class SetupLink {
  private readonly auth = inject(Auth);
  private readonly captcha = viewChild(Captcha);
  protected readonly byEmail = signal(false);
  protected readonly token = signal("");
  protected readonly sent = signal(false);
  protected readonly attempt = new Attempt();

  constructor() {
    inject(SignInOptions)
      .get()
      .then(
        ({ setupEmail }) => this.byEmail.set(setupEmail),
        () => {},
      );
  }

  protected async submit(): Promise<void> {
    const ask = () => this.auth.requestSetup(this.token());
    if (await this.attempt.run(ask, "Could not send the link.")) this.sent.set(true);
    else this.captcha()?.reset();
  }
}
