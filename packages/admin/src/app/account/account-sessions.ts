import { ChangeDetectionStrategy, Component, inject, input } from "@angular/core";
import { Api } from "../core/api";
import { Attempt } from "../core/attempt";
import { Auth } from "../core/auth";
import { shortDate } from "../shared/short-date";
import { Badge } from "../shared/ui/badge";
import { Button } from "../shared/ui/button";
import { ConfirmService } from "../shared/ui/confirm-dialog";
import { Table } from "../shared/ui/table";
import { deviceName, type OpenSession, signOutEverywhere } from "./account.api";

/** Where the person is signed in, and "Sign out everywhere". */
@Component({
  selector: "pw-account-sessions",
  imports: [Badge, Button, Table],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2 id="ac-sess" class="mb-3 flex items-center gap-2 font-semibold">Active sessions</h2>
    <table pwTable cards class="mb-3">
      <thead><tr><th>Device</th><th>Signed in</th><th>Last seen</th><th><span class="sr-only">This device</span></th></tr></thead>
      <tbody>
        @for (s of sessions(); track s.id) {
          <tr>
            <td class="break-all font-medium">{{ device(s.userAgent) }}</td>
            <td data-label="Signed in" class="tabular-nums text-fg-muted">{{ date(s.createdAt) }}</td>
            <td data-label="Last seen" class="tabular-nums text-fg-muted">{{ date(s.lastSeenAt) }}</td>
            <td>@if (s.current) { <pw-badge tone="primary">This device</pw-badge> }</td>
          </tr>
        }
      </tbody>
    </table>
    <button pwButton type="button" variant="danger" [busy]="attempt.busy()" (click)="signOut()">Sign out everywhere</button>
    @if (attempt.error()) { <p role="alert" class="mt-2 text-sm text-danger">{{ attempt.error() }}</p> }
  `,
})
export class AccountSessions {
  private readonly api = inject(Api);
  private readonly auth = inject(Auth);
  private readonly confirm = inject(ConfirmService);
  readonly sessions = input.required<OpenSession[]>();
  protected readonly attempt = new Attempt();
  protected readonly device = deviceName;
  protected readonly date = shortDate;

  protected async signOut(): Promise<void> {
    const ok = await this.confirm.ask({
      title: "Sign out everywhere",
      message: "All your sessions, including this one, will end, and every connected AI app is disconnected.",
      confirmLabel: "Sign out",
      danger: true,
    });
    if (!ok) return;
    await this.attempt.run(async () => {
      await signOutEverywhere(this.api);
      this.auth.expire();
    }, "Could not sign out everywhere. Try again.");
  }
}
