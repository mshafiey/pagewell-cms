import { ChangeDetectionStrategy, Component, computed, inject } from "@angular/core";
import { RouterLink, RouterLinkActive, RouterOutlet } from "@angular/router";
import { inboxLinks, screenLinks, settingsApps } from "../apps/apps.api";
import { InstalledApps } from "../apps/installed-apps";
import { Auth } from "../core/auth";
import { mayManageSettings, mayReadMessages } from "../core/roles";
import { NewMessages } from "../messages/new-messages";
import { settingsLinks } from "../settings/settings-links";

/** The signed-in frame: the top bar with the menu (with the apps' screens and settings) and sign out, and the current screen. */
@Component({
  selector: "pw-shell",
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  // Somebody else may have signed in from another tab: all tabs share one session.
  host: { "(window:focus)": "auth.check().catch(ignore)" },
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
    header strong {
      margin-inline-end: auto;
    }
    /* On a phone the menu gets its own full row under the name and "Sign out". */
    @media (max-width: 48rem) {
      nav {
        order: 1;
        flex-basis: 100%;
        gap: 0.5rem 1rem;
      }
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
        <a routerLink="/edit" routerLinkActive="active">Edit my website</a>
        <a routerLink="/pages" routerLinkActive="active">Pages</a>
        <a routerLink="/posts" routerLinkActive="active">Posts</a>
        <a routerLink="/photos" routerLinkActive="active">Photos</a>
        <a routerLink="/approvals" routerLinkActive="active">Approvals</a>
        @if (mayReadMessages(auth.user()?.role)) {
          <a routerLink="/messages" routerLinkActive="active">Messages{{ newMessages.total() ? " (" + newMessages.total() + ")" : "" }}</a>
        }
        <a routerLink="/business" routerLinkActive="active">Business and voice</a>
        @for (link of screens(); track link.plugin + "/" + link.screen.name) {
          <a [routerLink]="['/apps', link.plugin, link.screen.name]" routerLinkActive="active">{{ link.screen.label }}</a>
        }
        @for (link of inboxes(); track link.plugin + "/" + link.inbox.name) {
          <a [routerLink]="['/apps', link.plugin, 'inbox', link.inbox.name]" routerLinkActive="active">{{ link.inbox.label }}</a>
        }
        @for (app of settings(); track app.id) {
          <a [routerLink]="['/apps', app.id, 'settings']" routerLinkActive="active">{{ app.about.name }} settings</a>
        }
        @if (mayManageSettings(auth.user()?.role)) {
          <a routerLink="/apps" routerLinkActive="active" [routerLinkActiveOptions]="{ exact: true }">Apps</a>
        }
        @if (settingsLinks(auth.user()?.role).length) {
          <a routerLink="/settings" routerLinkActive="active">Settings</a>
        }
      </nav>
      <a routerLink="/account" [title]="auth.user()?.username">My account</a>
      <button type="button" class="secondary" (click)="signOut()">Sign out</button>
    </header>
    <main><router-outlet /></main>
  `,
})
export class Shell {
  protected readonly auth = inject(Auth);
  protected readonly ignore = () => false;
  protected readonly mayManageSettings = mayManageSettings;
  protected readonly mayReadMessages = mayReadMessages;
  protected readonly newMessages = inject(NewMessages);
  protected readonly settingsLinks = settingsLinks;
  private readonly apps = inject(InstalledApps);
  /** The screens, inboxes and settings of the apps that are on. */
  protected readonly screens = computed(() => screenLinks(this.apps.list()));
  protected readonly settings = computed(() => settingsApps(this.apps.list()));
  protected readonly inboxes = computed(() => inboxLinks(this.apps.list()));

  constructor() {
    // The menu works without the apps' links if they cannot load.
    this.apps.load().catch(() => {});
    // Nor does it need the number of new messages.
    if (mayReadMessages(this.auth.user()?.role)) this.newMessages.load().catch(() => {});
  }

  protected signOut(): void {
    void this.auth.signOut();
  }
}
