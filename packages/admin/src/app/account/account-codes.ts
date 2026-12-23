import { ChangeDetectionStrategy, Component, inject, input, output, signal } from "@angular/core";
import { Api } from "../core/api";
import { Attempt } from "../core/attempt";
import { RecoveryCodes } from "../sign-in/recovery-codes";
import { newRecoveryCodes } from "./account.api";

/** How many recovery codes are left, and a new set that replaces them. */
@Component({
  selector: "pw-account-codes",
  imports: [RecoveryCodes],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: block;
    }
  `,
  template: `
    <section class="card stack" aria-labelledby="recovery-codes">
      <h2 id="recovery-codes">Recovery codes</h2>
      @if (codes(); as list) {
        <pw-recovery-codes [codes]="list" (done)="codes.set(null)" />
      } @else {
        <p>
          @if (left()) { You have {{ left() }} left. }
          @else { <strong>You have none.</strong> }
          With one of them you choose a new password if you lose yours.
        </p>
        <div class="row">
          <button type="button" class="secondary" [disabled]="attempt.busy()" (click)="make()">Make new codes</button>
          @if (left()) { <span class="muted">The old ones then stop working.</span> }
        </div>
      }
      @if (attempt.error()) { <p role="alert" class="error">{{ attempt.error() }}</p> }
    </section>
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
