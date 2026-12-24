import { ChangeDetectionStrategy, Component, inject, input, output, signal } from "@angular/core";
import { Api } from "../core/api";
import { Attempt } from "../core/attempt";
import { Button } from "../shared/ui/button";
import { RecoveryCodes } from "../sign-in/recovery-codes";
import { newRecoveryCodes } from "./account.api";

/** How many recovery codes are left, and a new set that replaces them. */
@Component({
  selector: "pw-account-codes",
  imports: [Button, RecoveryCodes],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2 id="ac-codes" class="mb-3 flex items-center gap-2 font-semibold">Recovery codes</h2>
    @if (codes(); as list) {
      <pw-recovery-codes [codes]="list" (done)="codes.set(null)" />
    } @else {
      <p class="mb-3 text-sm text-fg-muted">
        @if (left()) { You have {{ left() }} left. }
        @else { <strong>You have none.</strong> }
        With one of them you choose a new password if you lose yours.
        @if (left()) { New codes replace the old ones. }
      </p>
      <button pwButton type="button" variant="secondary" [busy]="attempt.busy()" (click)="make()">Make new codes</button>
    }
    @if (attempt.error()) { <p role="alert" class="mt-2 text-sm text-danger">{{ attempt.error() }}</p> }
  `,
})
export class AccountCodes {
  private readonly api = inject(Api);
  readonly left = input.required<number>();
  readonly changed = output();
  /** The new set until the person says they saved it; shown once. */
  readonly codes = signal<string[] | null>(null);
  protected readonly attempt = new Attempt();

  protected async make(): Promise<void> {
    const make = async () => this.codes.set(await newRecoveryCodes(this.api));
    if (await this.attempt.run(make, "Could not make new codes. Try again.")) this.changed.emit();
  }
}
