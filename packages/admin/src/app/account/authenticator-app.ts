import { ChangeDetectionStrategy, Component, inject, input, output, signal } from "@angular/core";
import { Api } from "../core/api";
import { Attempt } from "../core/attempt";
import { TextField } from "../forms/text-field";
import { type AppSetup, confirmApp, removeApp, startApp } from "./account.api";
import { RemoveWay } from "./remove-way";

/** The authenticator app as a second step: turn it on with a first code, or remove it. */
@Component({
  selector: "pw-authenticator-app",
  imports: [RemoveWay, TextField],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: block;
    }
    code,
    ul {
      font-family: ui-monospace, monospace;
      overflow-wrap: anywhere;
    }
  `,
  template: `
    <section class="card stack" aria-labelledby="authenticator">
      <h2 id="authenticator">Authenticator app</h2>
      @if (setup(); as setup) {
        <p>1. Add this key to your app, <a [href]="setup.otpauthUrl">or open the app on this device</a>:
          <code>{{ setup.secret }}</code></p>
        <p>2. Keep these backup codes somewhere safe. Each one works once, if you lose your phone. They are shown only now.</p>
        <ul aria-label="Backup codes">
          @for (code of setup.backupCodes; track code) { <li>{{ code }}</li> }
        </ul>
        <form class="stack" (submit)="$event.preventDefault(); confirm()">
          <pw-text-field label="3. Type the code the app shows" autocomplete="one-time-code" [max]="6" [value]="code()" (changed)="code.set($event)" />
          <div class="row">
            <button type="submit" [disabled]="attempt.busy() || !code()">Turn it on</button>
            <button type="button" class="secondary" (click)="cancel()">Cancel</button>
          </div>
        </form>
      } @else if (removing()) {
        <pw-remove-way question="Sign in without the app?" [hasPassword]="hasPassword()" [remove]="remove" (closed)="closed($event)" />
      } @else if (on()) {
        <p class="ok">On: after your password you type a code from your app.</p>
        <div><button type="button" class="secondary" (click)="removing.set(true)">Remove the app</button></div>
      } @else {
        <p class="muted">After your password you type a code from an app on your phone, so a stolen password is not enough.</p>
        <div><button type="button" [disabled]="attempt.busy()" (click)="start()">Set up an app</button></div>
      }
      @if (attempt.error()) { <p role="alert" class="error">{{ attempt.error() }}</p> }
    </section>
  `,
})
export class AuthenticatorApp {
  private readonly api = inject(Api);
  readonly on = input.required<boolean>();
  readonly hasPassword = input.required<boolean>();
  readonly changed = output();
  /** The key and backup codes while the app is set up; shown once. */
  readonly setup = signal<AppSetup | null>(null);
  protected readonly code = signal("");
  protected readonly removing = signal(false);
  protected readonly attempt = new Attempt();
  protected readonly remove = (password: string) => removeApp(this.api, password);

  protected start(): Promise<boolean> {
    this.code.set("");
    return this.attempt.run(
      async () => this.setup.set(await startApp(this.api)),
      "Could not start. Try again.",
    );
  }

  protected cancel(): void {
    this.setup.set(null);
  }

  protected async confirm(): Promise<void> {
    const code = this.code().replace(/\s/g, "");
    const failure = "That code did not work. Type the one the app shows now.";
    if (!(await this.attempt.run(() => confirmApp(this.api, code), failure))) return;
    this.setup.set(null);
    this.changed.emit();
  }

  protected closed(removed: boolean): void {
    this.removing.set(false);
    if (removed) this.changed.emit();
  }
}
