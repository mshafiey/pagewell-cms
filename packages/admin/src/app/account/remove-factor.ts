import { ChangeDetectionStrategy, Component, inject, input, output, signal } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { Api, problemOf } from "../core/api";
import { Attempt } from "../core/attempt";
import { Button } from "../shared/ui/button";
import { ConfirmService } from "../shared/ui/confirm-dialog";
import { Explainer } from "../shared/ui/explainer";
import { Control, FormField } from "../shared/ui/form-field";
import { type Account, removeApp, removePasskey } from "./account.api";

/** "Lost a phone or security key?": turn the authenticator app off or remove one passkey. */
@Component({
  selector: "pw-remove-factor",
  imports: [FormsModule, Button, Control, Explainer, FormField],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2 id="ac-remove" class="mb-3 font-semibold">Lost a phone or security key?</h2>
    <pw-explainer id="remove-factor">
      <p>
        Here you remove a sign-in method you cannot use any more, then set up a new one. For safety you must
        have signed in during the last 15 minutes{{ account().hasPassword ? " and type your password" : "" }}.
        You are then signed out on your other devices. Locked out completely? Ask a site owner to reset your
        sign-in methods on the Team page.
      </p>
    </pw-explainer>
    @if (!account().totpEnabled && account().passkeys.length === 0) {
      <p class="text-sm text-fg-muted">You have no passkey or authenticator app to remove.</p>
    } @else {
      @if (account().hasPassword) {
        <pw-form-field label="Your password" class="mb-3 block" [error]="problem()">
          <input pwInput name="removePassword" type="password" autocomplete="current-password" [ngModel]="password()" (ngModelChange)="password.set($event)" />
        </pw-form-field>
      }
      <div class="flex flex-wrap gap-2">
        @if (account().totpEnabled) {
          <button pwButton type="button" variant="danger" [disabled]="!ready()" (click)="disableTotp()">Turn off authenticator app</button>
        }
        @for (p of account().passkeys; track p.id) {
          <button pwButton type="button" variant="danger" [disabled]="!ready()" (click)="removePasskey(p.id, p.name)">
            Remove passkey <span dir="auto">“{{ p.name }}”</span>
          </button>
        }
      </div>
    }
    @if (done()) { <p role="status" class="mt-2 text-sm text-success-soft-fg">{{ done() }}</p> }
    @if (attempt.error()) { <p role="alert" class="mt-2 text-sm text-danger">{{ attempt.error() }}</p> }
  `,
})
export class RemoveFactor {
  private readonly api = inject(Api);
  private readonly confirm = inject(ConfirmService);
  readonly account = input.required<Account>();
  readonly changed = output();
  protected readonly password = signal("");
  protected readonly problem = signal("");
  protected readonly done = signal("");
  protected readonly attempt = new Attempt();

  protected ready(): boolean {
    return !this.attempt.busy() && (!this.account().hasPassword || this.password().length > 0);
  }

  protected async disableTotp(): Promise<void> {
    const message = "Codes from your authenticator app and your backup codes stop working.";
    if (!(await this.ask("Turn off authenticator app", message, "Turn off"))) return;
    await this.run(() => removeApp(this.api, this.password()), "Authenticator app turned off.");
  }

  protected async removePasskey(id: string, name: string): Promise<void> {
    if (!(await this.ask("Remove passkey", `“${name}” can no longer be used to sign in.`, "Remove"))) return;
    await this.run(() => removePasskey(this.api, id, this.password()), "Passkey removed.");
  }

  private ask(title: string, message: string, confirmLabel: string): Promise<boolean> {
    return this.confirm.ask({ title, message, confirmLabel, danger: true });
  }

  private async run(remove: () => Promise<void>, success: string): Promise<void> {
    this.problem.set("");
    this.done.set("");
    const removed = await this.attempt.run(remove, "Could not remove the sign-in method.", (err) => {
      this.problem.set(problemOf(err, "currentPassword"));
      if (this.problem()) this.attempt.error.set("");
    });
    if (!removed) return;
    this.password.set("");
    this.done.set(success);
    this.changed.emit();
  }
}
