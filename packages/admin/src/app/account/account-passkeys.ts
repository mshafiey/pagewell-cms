import { ChangeDetectionStrategy, Component, inject, input, output, signal } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { Api } from "../core/api";
import { Attempt } from "../core/attempt";
import { passkeysWork } from "../core/passkeys";
import { shortDate } from "../shared/short-date";
import { Button } from "../shared/ui/button";
import { Control, FormField } from "../shared/ui/form-field";
import { Table } from "../shared/ui/table";
import { addPasskey, type Passkey } from "./account.api";

/** Passkeys as a second step: the list and a new one. `RemoveFactor` removes one. */
@Component({
  selector: "pw-account-passkeys",
  imports: [FormsModule, Button, Control, FormField, Table],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2 id="ac-pk" class="mb-3 flex items-center gap-2 font-semibold">Passkeys <span class="text-sm font-normal text-fg-muted">(optional 2FA)</span></h2>
    @if (passkeys().length === 0) { <p class="mb-3 text-sm text-fg-muted">No passkeys yet.</p> }
    @else {
      <table pwTable cards class="mb-3">
        <thead><tr><th>Name</th><th>Added</th><th>Last used</th></tr></thead>
        <tbody>
          @for (p of passkeys(); track p.id) {
            <tr>
              <td dir="auto" class="font-medium">{{ p.name }}</td>
              <td data-label="Added" class="tabular-nums text-fg-muted">{{ date(p.createdAt) }}</td>
              <td data-label="Last used" class="tabular-nums text-fg-muted">{{ p.lastUsedAt ? date(p.lastUsedAt) : "never" }}</td>
            </tr>
          }
        </tbody>
      </table>
    }
    @if (supported) {
      <form class="flex flex-wrap items-end gap-2" (ngSubmit)="add()">
        <pw-form-field label="Passkey name" class="min-w-0 flex-1">
          <input pwInput dir="auto" name="pkname" maxlength="60" [ngModel]="name()" (ngModelChange)="name.set($event)" />
        </pw-form-field>
        <button pwButton type="submit" [busy]="attempt.busy()">Add passkey</button>
      </form>
    } @else {
      <p class="text-sm">This browser cannot make passkeys. Use a newer one, or the authenticator app.</p>
    }
    @if (attempt.error()) { <p role="alert" class="mt-2 text-sm text-danger">{{ attempt.error() }}</p> }
  `,
})
export class AccountPasskeys {
  private readonly api = inject(Api);
  readonly passkeys = input.required<Passkey[]>();
  readonly changed = output();
  protected readonly supported = passkeysWork();
  protected readonly name = signal("My passkey");
  protected readonly attempt = new Attempt();
  protected readonly date = shortDate;

  protected async add(): Promise<void> {
    const add = () => addPasskey(this.api, this.name().trim() || "My passkey");
    if (await this.attempt.run(add, "Could not add the passkey.")) this.changed.emit();
  }
}
