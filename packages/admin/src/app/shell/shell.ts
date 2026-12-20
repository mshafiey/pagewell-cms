import { ChangeDetectionStrategy, Component, inject } from "@angular/core";
import { RouterLink, RouterLinkActive, RouterOutlet } from "@angular/router";
import { Auth } from "../core/auth";

/** The signed-in frame: the top bar with the menu and sign out, and the current screen. */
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
        <a routerLink="/approvals" routerLinkActive="active">Approvals</a>
      </nav>
      <span class="muted">{{ auth.user()?.username }}</span>
      <button type="button" class="secondary" (click)="signOut()">Sign out</button>
    </header>
    <main><router-outlet /></main>
  `,
})
export class Shell {
  protected readonly auth = inject(Auth);

  protected signOut(): void {
    void this.auth.signOut();
  }
}
