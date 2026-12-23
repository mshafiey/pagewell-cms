import { ChangeDetectionStrategy, Component, computed, inject } from "@angular/core";
import { RouterLink } from "@angular/router";
import { Auth } from "../core/auth";
import { Tile } from "../shared/tile";
import { settingsLinks } from "./settings-links";

/** The list of everything a person sets up once, one line each, so the main menu stays short. */
@Component({
  selector: "pw-settings",
  imports: [RouterLink, Tile],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    ul {
      overflow: hidden;
    }
    li {
      padding: 0;
    }
    a {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      min-block-size: 3.5rem;
      padding: 0.75rem;
      color: var(--fg);
      text-decoration: none;
    }
    a:hover {
      background: var(--hover);
    }
    .words {
      flex: 1;
      min-inline-size: 0;
    }
    strong {
      display: block;
      font-weight: 600;
    }
    small {
      font-weight: 400;
    }
  `,
  template: `
    <h1>Settings</h1>
    <p class="muted">Everything about your site in one place.</p>
    @if (links().length) {
      <ul class="card list">
        @for (link of links(); track link.path) {
          <li>
            <a [routerLink]="link.path">
              <pw-tile size="small" [icon]="link.icon" />
              <span class="words"><strong>{{ link.title }}</strong><small class="muted">{{ link.hint }}</small></span>
              <span class="muted" aria-hidden="true">›</span>
            </a>
          </li>
        }
      </ul>
    } @else {
      <p>Your role has no settings. Ask an owner or admin.</p>
    }
  `,
})
export class SettingsHub {
  private readonly auth = inject(Auth);
  protected readonly links = computed(() => settingsLinks(this.auth.user()?.role));
}
