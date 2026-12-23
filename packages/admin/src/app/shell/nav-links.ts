import { ChangeDetectionStrategy, Component, input } from "@angular/core";
import { RouterLink, RouterLinkActive } from "@angular/router";
import { Icon } from "../shared/icon";
import type { NavItem } from "./nav";

/** A number beside a menu line, and what it counts ("waiting", "new"). */
export type NavCount = { count: number; what: string };

/** Lines of the menu with an icon each: the left menu and the "More" sheet of a phone. */
@Component({
  selector: "pw-nav-links",
  imports: [RouterLink, RouterLinkActive, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    ul {
      display: grid;
      gap: 0.125rem;
      list-style: none;
      margin: 0;
      padding: 0;
    }
    a {
      display: flex;
      align-items: center;
      gap: 0.625rem;
      min-block-size: 2.375rem;
      padding-inline: 0.625rem;
      border-radius: var(--radius-md);
      color: var(--fg);
      text-decoration: none;
    }
    :host(.quiet) a {
      color: var(--muted);
    }
    a:hover {
      background: var(--hover);
    }
    a.active,
    :host(.quiet) a.active {
      background: var(--primary);
      color: var(--primary-fg);
    }
    .count {
      margin-inline-start: auto;
      padding: 0.125rem 0.5rem;
      border-radius: 99rem;
      background: var(--primary-soft);
      color: var(--primary-soft-fg);
      font-size: 0.75rem;
      font-weight: 600;
    }
    @media (max-width: 64rem) {
      a {
        min-block-size: 2.75rem;
      }
    }
  `,
  template: `
    <ul>
      @for (item of items(); track item.path) {
        <li>
          <a class="press" [routerLink]="item.path" routerLinkActive="active" [routerLinkActiveOptions]="{ exact: !!item.exact }" ariaCurrentWhenActive="page">
            <pw-icon [name]="item.icon" />
            <span>{{ item.label }}</span>
            @if (counts()[item.path]; as n) {
              @if (n.count) { <span class="count">{{ n.count }}<span class="sr-only"> {{ n.what }}</span></span> }
            }
          </a>
        </li>
      }
    </ul>
  `,
})
export class NavLinks {
  readonly items = input.required<readonly NavItem[]>();
  readonly counts = input<Record<string, NavCount>>({});
}
