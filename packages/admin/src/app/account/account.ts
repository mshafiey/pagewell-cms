import { ChangeDetectionStrategy, Component, computed, inject, signal, viewChild } from "@angular/core";
import { Api } from "../core/api";
import { Attempt } from "../core/attempt";
import { Auth } from "../core/auth";
import type { HoldsWork } from "../core/unsaved.guard";
import { TextField } from "../forms/text-field";
import { type Account, readAccount, rename } from "./account.api";
import { AccountCodes } from "./account-codes";
import { AccountPasskeys } from "./account-passkeys";
import { AccountPassword } from "./account-password";
import { AccountSessions } from "./account-sessions";
import { AuthenticatorApp } from "./authenticator-app";
import { SignInAgain } from "./sign-in-again";

/** The signed-in person's own name, ways to sign in, and where they are signed in. For every role. */
@Component({
  selector: "pw-my-account",
  imports: [
    AccountCodes,
    AccountPasskeys,
    AccountPassword,
    AccountSessions,
    AuthenticatorApp,
    SignInAgain,
    TextField,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { "(window:beforeunload)": "unsaved() && $event.preventDefault()" },
  template: `
    <h1>My account</h1>
    @if (account(); as me) {
      <div class="stack">
        <p>You sign in as <bdi><strong>{{ me.username }}</strong></bdi>@if (me.email) { or <bdi>{{ me.email }}</bdi>}.</p>
        <pw-sign-in-again to="To change how you sign in" [sessions]="me.sessions" />
        <form class="card stack" (submit)="$event.preventDefault(); saveName()">
          <h2>Your name</h2>
          <pw-text-field label="Name on your posts" autocomplete="name" [max]="80" [value]="name()" (changed)="name.set($event)" />
          <div class="row">
            <button type="submit" [disabled]="attempt.busy() || !name().trim() || !renamed()">Save your name</button>
            @if (nameSaved()) { <span role="status" class="ok">Saved.</span> }
          </div>
          @if (attempt.error()) { <p role="alert" class="error">{{ attempt.error() }}</p> }
        </form>
        @if (me.hasPassword) { <pw-account-password (changed)="load()" /> }
        <pw-authenticator-app [on]="me.totpEnabled" [hasPassword]="me.hasPassword" (changed)="load()" />
        <pw-account-passkeys [passkeys]="me.passkeys" [hasPassword]="me.hasPassword" (changed)="load()" />
        @if (me.hasPassword) { <pw-account-codes [left]="me.recoveryCodesLeft" (changed)="load()" /> }
        <pw-account-sessions [sessions]="me.sessions" />
      </div>
    } @else if (failed()) {
      <p role="alert" class="error">Could not load your account. Reload the page.</p>
    } @else {
      <p class="muted">Loading…</p>
    }
  `,
})
export class MyAccount implements HoldsWork {
  private readonly api = inject(Api);
  private readonly auth = inject(Auth);
  protected readonly account = signal<Account | null>(null);
  protected readonly failed = signal(false);
  protected readonly name = signal("");
  protected readonly nameSaved = signal(false);
  protected readonly attempt = new Attempt();
  private readonly codes = viewChild(AccountCodes);
  private readonly app = viewChild(AuthenticatorApp);
  protected readonly renamed = computed(() => this.name().trim() !== (this.account()?.displayName ?? ""));

  constructor() {
    void this.load();
  }

  /** A typed name, or codes that are shown only once and not put away yet. */
  unsaved(): boolean {
    return this.renamed() || !!this.codes()?.codes() || !!this.app()?.setup();
  }

  /** Reads the account again after a change; a name typed meanwhile stays. */
  protected async load(): Promise<void> {
    const typed = this.renamed();
    try {
      const account = await readAccount(this.api);
      this.account.set(account);
      if (!typed) this.name.set(account.displayName);
    } catch {
      this.failed.set(true);
    }
  }

  protected async saveName(): Promise<void> {
    const name = this.name().trim();
    this.nameSaved.set(false);
    const saved = await this.attempt.run(
      () => rename(this.api, this.auth.user()?.userId ?? "", name),
      "Could not save your name. Try again.",
    );
    if (!saved) return;
    this.account.update((me) => me && { ...me, displayName: name });
    this.name.set(name);
    this.nameSaved.set(true);
  }
}
