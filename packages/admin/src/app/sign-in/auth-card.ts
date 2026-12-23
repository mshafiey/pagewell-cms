import { ChangeDetectionStrategy, Component, input } from "@angular/core";
import type { IconName } from "../shared/icon";
import { Tile, type Tint } from "../shared/tile";

/** The frame of the signed-out screens: one centred card with the product name, an icon and the `h1`. */
@Component({
  selector: "pw-auth-card",
  imports: [Tile],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: block;
      min-block-size: 100dvh;
      padding-block: 5rem;
      padding-inline: 1rem;
      background: var(--hero-gradient);
    }
    main {
      max-inline-size: 24rem;
      margin-inline: auto;
      padding: 1.75rem;
    }
    .brand {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      margin-block: 0 1.25rem;
      font-weight: 700;
    }
    .brand span {
      display: grid;
      place-items: center;
      inline-size: 1.75rem;
      block-size: 1.75rem;
      border-radius: var(--radius-md);
      background: var(--brand-gradient);
      color: #fff;
    }
    h1 {
      margin-block: 1rem;
    }
    @media (max-width: 40rem) {
      :host {
        padding-block: 2.5rem;
      }
      main {
        padding: 1.25rem;
      }
    }
  `,
  template: `
    <main class="card">
      <p class="brand"><span aria-hidden="true">P</span>Pagewell</p>
      <pw-tile size="large" [icon]="icon()" [tint]="tint()" />
      <h1>{{ title() }}</h1>
      <div class="stack"><ng-content /></div>
    </main>
  `,
})
export class AuthCard {
  readonly title = input.required<string>();
  readonly icon = input.required<IconName>();
  readonly tint = input.required<Tint>();
}
