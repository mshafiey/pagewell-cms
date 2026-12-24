import { ChangeDetectionStrategy, Component, inject, output, signal } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { Api, errorMessage } from "../core/api";
import { Auth } from "../core/auth";
import { askPasskey } from "../core/passkeys";
import { Button } from "../shared/ui/button";
import { Control, FormField } from "../shared/ui/form-field";

/** The second step after the password or a link, only for people who turned it on. */
@Component({
  selector: "pw-two-factor",
  imports: [FormsModule, Button, Control, FormField],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: "block space-y-4" },
  template: `
    <p class="text-sm text-fg-muted">One more step: confirm it is you.</p>
    @if (auth.methods().includes("passkey")) {
      <button pwButton type="button" class="w-full" [disabled]="action() === 'totp'" [busy]="action() === 'passkey'" (click)="passkey()">Use a passkey</button>
    }
    @if (auth.methods().includes("totp")) {
      <form class="space-y-3" (ngSubmit)="totp()">
        <pw-form-field label="Authenticator or backup code">
          <input pwInput name="code" autocomplete="one-time-code" [ngModel]="code()" (ngModelChange)="code.set($event)" />
        </pw-form-field>
        <button pwButton variant="secondary" type="submit" class="w-full" [disabled]="action() === 'passkey' || !code()" [busy]="action() === 'totp'">
          Sign in with code
        </button>
      </form>
    }
    @if (error()) { <p role="alert" class="text-sm text-danger">{{ error() }}</p> }
    <p class="text-sm"><button type="button" class="font-medium text-primary underline" (click)="auth.ticket.set(null)">Start over</button></p>
  `,
})
export class TwoFactor {
  protected readonly auth = inject(Auth);
  private readonly api = inject(Api);
  readonly done = output();
  protected readonly code = signal("");
  protected readonly error = signal("");
  /** Which button started the call that runs: it shows busy, the other one is off. */
  protected readonly action = signal<"passkey" | "totp" | null>(null);

  protected passkey(): Promise<void> {
    const prove = async () =>
      this.auth.secondFactor("auth/passkey/login/verify", await askPasskey(this.api, this.auth.ticket()));
    return this.run("passkey", prove, "Passkey sign-in failed. Try again, or use a code if you have one.");
  }

  protected totp(): Promise<void> {
    const prove = () => this.auth.secondFactor("auth/totp/login", { code: this.code().trim() });
    return this.run("totp", prove, "That code was not accepted.");
  }

  private async run(action: "passkey" | "totp", prove: () => Promise<boolean>, failure: string) {
    this.action.set(action);
    this.error.set("");
    try {
      if (await prove()) this.done.emit();
    } catch (err) {
      this.error.set(errorMessage(err, failure));
    } finally {
      this.action.set(null);
    }
  }
}
