import { ChangeDetectionStrategy, Component, inject, type OnInit, signal } from "@angular/core";
import { RouterLink } from "@angular/router";
import type { PluginInfo } from "@pagewell/schemas";
import { Api, errorMessage } from "../core/api";
import { EmptyState } from "../shared/empty-state";
import { turnApp } from "./apps.api";
import { InstalledApps } from "./installed-apps";

/** The apps of this site: what each one is, and turning it on or off (owners and admins). */
@Component({
  selector: "pw-apps",
  imports: [RouterLink, EmptyState],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h1>Apps</h1>
    <p class="muted">Extra features for your site. A developer installs them; you turn them on here.</p>
    @if (notice()) { <p role="status" class="ok">{{ notice() }}</p> }
    @if (error()) { <p role="alert" class="error">{{ error() }}</p> }
    <div class="stack">
      @for (app of apps.list(); track app.id) {
        <section class="card stack" [attr.aria-label]="app.about.name">
          <h2>{{ app.about.name }} <small class="badge {{ app.status }}">{{ app.status === "off" ? "Off" : "On" }}</small></h2>
          <p>{{ app.about.what }}</p>
          <p class="muted">Adds: {{ app.about.adds }}</p>
          @if (app.status === "off") {
            <button type="button" [disabled]="busy()" (click)="turn(app, true)">Turn on</button>
          } @else if (confirm() === app.id) {
            <p>Visitors will no longer see its pages, its parts of other pages and its forms. Links you made to its
              pages, like in the site menu, stay and lead to “not found”. It leaves the admin menu, and your AI
              cannot use it.</p>
            <p>Nothing is deleted. Its content, settings and messages are back when you turn it on again.</p>
            <div class="row">
              <button type="button" [disabled]="busy()" (click)="turn(app, false)">Yes, turn it off</button>
              <button type="button" class="secondary" (click)="confirm.set('')">Cancel</button>
            </div>
          } @else {
            <div class="row">
              @if (app.settings.length) { <a [routerLink]="['/apps', app.id, 'settings']">Settings</a> }
              <button type="button" class="secondary" (click)="confirm.set(app.id)">Turn off</button>
            </div>
          }
        </section>
      } @empty {
        @if (loaded()) { <pw-empty-state icon="grid" title="No apps are installed on this site." /> }
      }
    </div>
  `,
})
export class Apps implements OnInit {
  private readonly api = inject(Api);
  protected readonly apps = inject(InstalledApps);
  protected readonly loaded = signal(false);
  /** The id of the app whose turning off waits for a yes. */
  protected readonly confirm = signal("");
  protected readonly busy = signal(false);
  protected readonly notice = signal("");
  protected readonly error = signal("");

  ngOnInit(): void {
    void this.run(() => this.apps.load(), "", "Could not load the apps.").then(() =>
      this.loaded.set(!this.error()),
    );
  }

  protected turn(app: PluginInfo, on: boolean): Promise<void> {
    return this.run(
      async () => {
        await turnApp(this.api, app.id, on);
        await this.apps.load();
      },
      `${app.about.name} is ${on ? "on" : "off"}.`,
      `Something went wrong. Reload the page to see if ${app.about.name} is ${on ? "on" : "off"}.`,
    );
  }

  private async run(action: () => Promise<void>, done: string, failure: string): Promise<void> {
    this.busy.set(true);
    this.notice.set("");
    this.error.set("");
    try {
      await action();
      this.notice.set(done);
    } catch (err) {
      this.error.set(errorMessage(err, failure));
    } finally {
      this.confirm.set("");
      this.busy.set(false);
    }
  }
}
