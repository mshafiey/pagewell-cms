import { ChangeDetectionStrategy, Component, computed, inject } from "@angular/core";
import { RouterLink } from "@angular/router";
import { Auth } from "../core/auth";
import { settingsLinks } from "./settings-links";

/** The list of everything a person sets up once, one line each, so the main menu stays short. */
@Component({
  selector: "pw-settings",
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    a {
      display: block;
      text-decoration: none;
    }
    strong {
      display: block;
      text-decoration: underline;
    }
  `,
  template: `
    <h1>Settings</h1>
    @if (links().length) {
      <ul class="card list">
        @for (link of links(); track link.path) {
          <li><a [routerLink]="link.path"><strong>{{ link.title }}</strong><span class="muted">{{ link.hint }}</span></a></li>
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
