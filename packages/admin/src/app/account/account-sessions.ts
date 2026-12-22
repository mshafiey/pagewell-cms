import { ChangeDetectionStrategy, Component, effect, inject, input, signal, untracked } from "@angular/core";
import type { OAuthGrantSummary } from "@pagewell/schemas";
import { Api } from "../core/api";
import { Attempt } from "../core/attempt";
import { Auth } from "../core/auth";
import { deviceName, disconnectAiApp, listAiApps, type OpenSession, signOutEverywhere } from "./account.api";

/** Where the person is signed in, the AI apps that work for them, and "sign out everywhere". */
@Component({
  selector: "pw-account-sessions",
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: block;
    }
  `,
  template: `
    <section class="card stack" aria-labelledby="sessions">
      <h2 id="sessions">Where you are signed in</h2>
      <ul>
        @for (session of sessions(); track session.id) {
          <li>{{ device(session.userAgent) }}
            <span class="muted">{{ session.current ? "this one" : "last used " + when(session.lastSeenAt) }}</span></li>
        }
      </ul>
      @for (app of apps(); track app.id) {
        <div class="row">
          <span>AI app <bdi>{{ app.clientName }}</bdi> <span class="muted">connected {{ when(app.createdAt) }}</span></span>
          <button type="button" class="secondary" [attr.aria-label]="'Disconnect ' + app.clientName" [disabled]="attempt.busy()" (click)="disconnect(app)">Disconnect</button>
        </div>
      }
      @if (asking()) {
        <p>This signs you out on every device, also here, and disconnects your AI apps.</p>
        <div class="row">
          <button type="button" [disabled]="attempt.busy()" (click)="signOut()">Yes, sign out everywhere</button>
          <button type="button" class="secondary" (click)="asking.set(false)">Cancel</button>
        </div>
      } @else {
        <div><button type="button" class="secondary" (click)="asking.set(true)">Sign out everywhere</button></div>
      }
      @if (attempt.error()) { <p role="alert" class="error">{{ attempt.error() }}</p> }
    </section>
  `,
})
export class AccountSessions {
  private readonly api = inject(Api);
  private readonly auth = inject(Auth);
  readonly sessions = input.required<OpenSession[]>();
  protected readonly apps = signal<OAuthGrantSummary[]>([]);
  protected readonly asking = signal(false);
  protected readonly attempt = new Attempt();
  protected readonly device = deviceName;
  protected readonly when = (iso: string) => new Date(iso).toLocaleString(document.documentElement.lang);

  constructor() {
    // The account was read again: a new password, for example, also disconnected the AI apps.
    effect(() => {
      this.sessions();
      untracked(() => void this.loadApps());
    });
  }

  private loadApps(): Promise<boolean> {
    const load = async () => this.apps.set(await listAiApps(this.api));
    return this.attempt.run(load, "Could not load your AI apps. Reload the page.");
  }

  protected disconnect({ id }: OAuthGrantSummary): Promise<boolean> {
    return this.attempt.run(async () => {
      await disconnectAiApp(this.api, id);
      this.apps.update((all) => all.filter((app) => app.id !== id));
    }, "Could not disconnect it. Try again.");
  }

  protected signOut(): Promise<boolean> {
    return this.attempt.run(async () => {
      await signOutEverywhere(this.api);
      this.auth.expire();
    }, "Could not sign out everywhere. Try again.");
  }
}
