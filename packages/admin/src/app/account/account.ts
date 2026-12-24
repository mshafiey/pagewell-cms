import { ChangeDetectionStrategy, Component, inject, signal, viewChild } from "@angular/core";
import { Api } from "../core/api";
import type { HoldsWork } from "../core/unsaved.guard";
import { Card } from "../shared/ui/card";
import { PageHeader } from "../shared/ui/page-header";
import { type Account, readAccount } from "./account.api";
import { AccountAiApps } from "./account-ai-apps";
import { AccountCodes } from "./account-codes";
import { AccountPasskeys } from "./account-passkeys";
import { AccountSessions } from "./account-sessions";
import { AuthenticatorApp } from "./authenticator-app";
import { ChangeName } from "./change-name";
import { ChangePassword } from "./change-password";
import { RemoveFactor } from "./remove-factor";
import { SignInAgain } from "./sign-in-again";

/** The signed-in person's own name, ways to sign in, AI apps and devices. For every role. */
@Component({
  selector: "pw-my-account",
  imports: [
    AccountAiApps,
    AccountCodes,
    AccountPasskeys,
    AccountSessions,
    AuthenticatorApp,
    Card,
    ChangeName,
    ChangePassword,
    PageHeader,
    RemoveFactor,
    SignInAgain,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: "pw-kit block", "(window:beforeunload)": "unsaved() && $event.preventDefault()" },
  template: `
    <pw-page-header title="My account" description="Your name, password, sign-in security, AI apps and devices." />
    @if (failed()) { <p role="alert" class="mb-3 text-danger">Could not load your account.</p> }
    @if (account(); as a) {
      <pw-sign-in-again class="mb-4" to="To change how you sign in" [sessions]="a.sessions" />
      <div class="grid items-start gap-4 lg:grid-cols-2">
        <section pwPanel><pw-change-name [stored]="a.displayName" (changed)="load()" /></section>
        @if (a.hasPassword) { <section pwPanel><pw-change-password (changed)="load()" /></section> }
        <section pwPanel aria-labelledby="ac-totp"><pw-authenticator-app [on]="a.totpEnabled" (changed)="load()" /></section>
        <section pwPanel aria-labelledby="ac-pk"><pw-account-passkeys [passkeys]="a.passkeys" (changed)="load()" /></section>
        <section pwPanel aria-labelledby="ac-ai"><pw-account-ai-apps [account]="a" /></section>
        @if (a.hasPassword) {
          <section pwPanel aria-labelledby="ac-codes"><pw-account-codes [left]="a.recoveryCodesLeft" (changed)="load()" /></section>
        }
        <section pwPanel class="lg:col-span-2" aria-labelledby="ac-remove"><pw-remove-factor [account]="a" (changed)="load()" /></section>
        <section pwPanel class="lg:col-span-2" aria-labelledby="ac-sess"><pw-account-sessions [sessions]="a.sessions" /></section>
      </div>
    }
  `,
})
export class MyAccount implements HoldsWork {
  private readonly api = inject(Api);
  protected readonly account = signal<Account | null>(null);
  protected readonly failed = signal(false);
  private readonly name = viewChild(ChangeName);
  private readonly codes = viewChild(AccountCodes);
  private readonly app = viewChild(AuthenticatorApp);

  constructor() {
    void this.load();
  }

  /** A typed name, or codes that are shown only once and not put away yet. */
  unsaved(): boolean {
    return !!this.name()?.renamed() || !!this.codes()?.codes() || !!this.app()?.setup();
  }

  /** Reads the account again after a change. */
  protected async load(): Promise<void> {
    this.failed.set(false);
    try {
      this.account.set(await readAccount(this.api));
    } catch {
      this.failed.set(true);
    }
  }
}
