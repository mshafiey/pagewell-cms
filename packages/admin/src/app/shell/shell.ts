import { ChangeDetectionStrategy, Component, inject, signal } from "@angular/core";
import { RouterLink, RouterLinkActive, RouterOutlet } from "@angular/router";
import type { PluginInfo } from "@pagewell/schemas";
import { listApps, type ScreenLink, screenLinks, settingsApps } from "../apps/apps.api";
import { Api } from "../core/api";
import { Auth } from "../core/auth";

/** The signed-in frame: the top bar with the menu (with the apps' screens and settings) and sign out, and the current screen. */
@Component({
  selector: "pw-shell",
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    header {
      display: flex;
      flex-wrap: wrap;
      gap: 1rem;
      align-items: center;
      padding-block: 0.6rem;
      padding-inline: 1rem;
      background: var(--surface);
      border-block-end: 1px solid var(--border);
    }
    nav {
      display: flex;
      flex-wrap: wrap;
      gap: 1rem;
      flex: 1;
    }
    nav a.active {
      font-weight: 700;
    }
    main {
      max-inline-size: 60rem;
      margin-inline: auto;
      padding: 1rem;
    }
  `,
  template: `
    <header>
      <strong>Pagewell</strong>
      <nav aria-label="Main">
        <a routerLink="/" routerLinkActive="active" [routerLinkActiveOptions]="{ exact: true }">Home</a>
        <a routerLink="/pages" routerLinkActive="active">Pages</a>
        <a routerLink="/photos" routerLinkActive="active">Photos</a>
        <a routerLink="/approvals" routerLinkActive="active">Approvals</a>
        @for (link of screens(); track link.plugin + "/" + link.screen.name) {
          <a [routerLink]="['/apps', link.plugin, link.screen.name]" routerLinkActive="active">{{ link.screen.label }}</a>
        }
        @for (app of settings(); track app.id) {
          <a [routerLink]="['/apps', app.id, 'settings']" routerLinkActive="active">{{ app.about.name }} settings</a>
        }
      </nav>
      <span class="muted">{{ auth.user()?.username }}</span>
      <button type="button" class="secondary" (click)="signOut()">Sign out</button>
    </header>
    <main><router-outlet /></main>
  `,
})
export class Shell {
  protected readonly auth = inject(Auth);
  /** The screens and settings of the apps that are on; the menu works without them if they cannot load. */
  protected readonly screens = signal<ScreenLink[]>([]);
  protected readonly settings = signal<PluginInfo[]>([]);

  constructor() {
    listApps(inject(Api)).then(
      (apps) => {
        this.screens.set(screenLinks(apps));
        this.settings.set(settingsApps(apps));
      },
      () => this.screens.set([]),
    );
  }

  protected signOut(): void {
    void this.auth.signOut();
  }
}
