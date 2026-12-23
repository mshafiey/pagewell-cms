import { ChangeDetectionStrategy, Component, inject, input, output, signal } from "@angular/core";
import { Api } from "../core/api";
import { Attempt } from "../core/attempt";
import { passkeysWork } from "../core/passkeys";
import { TextField } from "../forms/text-field";
import { addPasskey, type Passkey, removePasskey } from "./account.api";
import { RemoveWay } from "./remove-way";

/** Passkeys as a second step: the list, a new one, and remove. */
@Component({
  selector: "pw-account-passkeys",
  imports: [RemoveWay, TextField],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: block;
    }
  `,
  template: `
    <section class="card stack" aria-labelledby="passkeys">
      <h2 id="passkeys">Passkeys</h2>
      <p class="muted">After your password you confirm with your finger, your face or a security key. Have a second way too,
        another passkey or the app, so a lost device does not lock you out.</p>
      @for (key of passkeys(); track key.id) {
        @if (removing() === key.id) {
          <pw-remove-way [question]="'Remove “' + key.name + '”?'" [hasPassword]="hasPassword()" [remove]="remove(key.id)" (closed)="closed($event)" />
        } @else {
          <div class="row">
            <span><bdi>{{ key.name }}</bdi> <span class="muted">added {{ day(key.createdAt) }}</span></span>
            <button type="button" class="secondary" [attr.aria-label]="'Remove ' + key.name" (click)="removing.set(key.id)">Remove</button>
          </div>
        }
      }
      @if (supported) {
        <form class="stack" (submit)="$event.preventDefault(); add()">
          <pw-text-field label="Name of the new passkey" hint="Like “My phone”, so you know it later." [max]="60" [value]="name()" (changed)="name.set($event)" />
          <div><button type="submit" [disabled]="attempt.busy() || !name().trim()">Add a passkey</button></div>
        </form>
      } @else {
        <p>This browser cannot make passkeys. Use a newer one, or the authenticator app.</p>
      }
      @if (attempt.error()) { <p role="alert" class="error">{{ attempt.error() }}</p> }
    </section>
  `,
})
export class AccountPasskeys {
  private readonly api = inject(Api);
  readonly passkeys = input.required<Passkey[]>();
  readonly hasPassword = input.required<boolean>();
  readonly changed = output();
  protected readonly supported = passkeysWork();
  protected readonly name = signal("");
  /** The id of the one being removed. */
  protected readonly removing = signal("");
  protected readonly attempt = new Attempt();
  protected readonly day = (iso: string) => new Date(iso).toLocaleDateString(document.documentElement.lang);
  protected readonly remove = (id: string) => (password: string) => removePasskey(this.api, id, password);

  protected async add(): Promise<void> {
    const add = () => addPasskey(this.api, this.name().trim());
    if (!(await this.attempt.run(add, "No passkey was added. Try again."))) return;
    this.name.set("");
    this.changed.emit();
  }

  protected closed(removed: boolean): void {
    this.removing.set("");
    if (removed) this.changed.emit();
  }
}
