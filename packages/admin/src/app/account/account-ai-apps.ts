import { ChangeDetectionStrategy, Component, effect, inject, input, signal, untracked } from "@angular/core";
import { RouterLink } from "@angular/router";
import type { OAuthGrantSummary } from "@pagewell/schemas";
import { Api } from "../core/api";
import { Attempt } from "../core/attempt";
import { Auth } from "../core/auth";
import { mayManageSettings } from "../core/roles";
import { shortDate } from "../shared/short-date";
import { Button } from "../shared/ui/button";
import { ConfirmService } from "../shared/ui/confirm-dialog";
import { type Account, disconnectAiApp, listAiApps } from "./account.api";

/** The AI apps that work for this person, and "Disconnect". */
@Component({
  selector: "pw-account-ai-apps",
  imports: [RouterLink, Button],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2 id="ac-ai" class="mb-3 flex items-center gap-2 font-semibold">Connected AI apps</h2>
    @if (grants().length === 0) {
      <p class="text-sm text-fg-muted">No AI app is connected.
        @if (mayConnect()) { <a class="text-primary underline" routerLink="/connect-ai">Connect your AI assistant</a> to start. }</p>
    } @else {
      <ul class="divide-y divide-border">
        @for (g of grants(); track g.id) {
          <li class="flex min-h-11 flex-wrap items-center justify-between gap-2 py-2">
            <span class="min-w-0">
              <span dir="auto" class="block font-medium">{{ g.clientName }}</span>
              <span class="text-xs text-fg-muted">Connected {{ date(g.createdAt) }}</span>
            </span>
            <button pwButton type="button" size="sm" variant="danger" [busy]="attempt.busy()" (click)="disconnect(g)">Disconnect</button>
          </li>
        }
      </ul>
    }
    @if (attempt.error()) { <p role="alert" class="mt-2 text-sm text-danger">{{ attempt.error() }}</p> }
  `,
})
export class AccountAiApps {
  private readonly api = inject(Api);
  private readonly auth = inject(Auth);
  private readonly confirm = inject(ConfirmService);
  /** Read again with the account: a new password, for example, also disconnects the apps. */
  readonly account = input.required<Account>();
  protected readonly grants = signal<OAuthGrantSummary[]>([]);
  protected readonly attempt = new Attempt();
  protected readonly date = shortDate;
  protected readonly mayConnect = () => mayManageSettings(this.auth.user()?.role);

  constructor() {
    effect(() => {
      this.account();
      untracked(() => void this.load());
    });
  }

  private load(): Promise<boolean> {
    const load = async () => this.grants.set(await listAiApps(this.api));
    return this.attempt.run(load, "Could not load your connected AI apps.");
  }

  protected async disconnect({ id, clientName }: OAuthGrantSummary): Promise<void> {
    const ok = await this.confirm.ask({
      title: "Disconnect app",
      message: `${clientName} loses access to this site at once.`,
      confirmLabel: "Disconnect",
      danger: true,
    });
    if (!ok) return;
    await this.attempt.run(async () => {
      await disconnectAiApp(this.api, id);
      this.grants.update((all) => all.filter((g) => g.id !== id));
    }, "Could not disconnect the app.");
  }
}
