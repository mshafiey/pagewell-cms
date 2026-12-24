import { ChangeDetectionStrategy, Component, inject, input, output, signal } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { Api } from "../core/api";
import { Attempt } from "../core/attempt";
import { Badge } from "../shared/ui/badge";
import { Button } from "../shared/ui/button";
import { Control, FormField } from "../shared/ui/form-field";
import { type AppSetup, confirmApp, startApp } from "./account.api";

/** The authenticator app as a second step: turn it on with a first code. `RemoveFactor` turns it off. */
@Component({
  selector: "pw-authenticator-app",
  imports: [FormsModule, Badge, Button, Control, FormField],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2 id="ac-totp" class="mb-3 flex items-center gap-2 font-semibold">Authenticator app (TOTP)</h2>
    @if (on()) { <pw-badge tone="success">TOTP is on</pw-badge> }
    @else if (setup(); as e) {
      <p class="mb-2 text-sm">Add this key to your authenticator app, <a class="text-primary underline" [href]="e.otpauthUrl">or open the app on this device</a>. Then enter a code.</p>
      <p class="mb-3 break-all rounded-lg bg-subtle p-2" dir="ltr"><code>{{ e.secret }}</code></p>
      <p class="mb-1 text-sm font-medium">Backup codes (shown once, keep them safe):</p>
      <ul class="mb-3 grid grid-cols-2 gap-1 font-mono text-sm" dir="ltr" aria-label="Backup codes">
        @for (c of e.backupCodes; track c) { <li>{{ c }}</li> }
      </ul>
      <form class="flex flex-wrap items-end gap-2" (ngSubmit)="confirm()">
        <pw-form-field label="Code">
          <input pwInput dir="ltr" inputmode="numeric" autocomplete="one-time-code" name="code" [ngModel]="code()" (ngModelChange)="code.set($event)" />
        </pw-form-field>
        <button pwButton type="submit" [disabled]="!code()" [busy]="attempt.busy()">Confirm</button>
        <button pwButton type="button" variant="ghost" (click)="setup.set(null)">Cancel</button>
      </form>
    } @else {
      <p class="mb-3 text-sm text-fg-muted">Ask for a 6-digit code from your phone when you sign in.</p>
      <button pwButton type="button" variant="secondary" [busy]="attempt.busy()" (click)="start()">Set up TOTP</button>
    }
    @if (attempt.error()) { <p role="alert" class="mt-2 text-sm text-danger">{{ attempt.error() }}</p> }
  `,
})
export class AuthenticatorApp {
  private readonly api = inject(Api);
  readonly on = input.required<boolean>();
  readonly changed = output();
  /** The key and backup codes while the app is set up; shown once. */
  readonly setup = signal<AppSetup | null>(null);
  protected readonly code = signal("");
  protected readonly attempt = new Attempt();

  protected start(): Promise<boolean> {
    this.code.set("");
    return this.attempt.run(
      async () => this.setup.set(await startApp(this.api)),
      "Could not start TOTP setup.",
    );
  }

  protected async confirm(): Promise<void> {
    const code = this.code().replace(/\s/g, "");
    if (!(await this.attempt.run(() => confirmApp(this.api, code), "That code did not work."))) return;
    this.setup.set(null);
    this.changed.emit();
  }
}
