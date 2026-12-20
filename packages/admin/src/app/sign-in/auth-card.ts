import { ChangeDetectionStrategy, Component, input } from "@angular/core";

/** The frame of the signed-out screens: one centred card with the product name and the `h1`. */
@Component({
  selector: "pw-auth-card",
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: block;
      padding-block: 3rem;
      padding-inline: 1rem;
    }
    main {
      max-inline-size: 26rem;
      margin-inline: auto;
    }
    .brand {
      font-weight: 700;
      margin-block: 0 1rem;
    }
  `,
  template: `
    <main class="card">
      <p class="brand">Pagewell</p>
      <h1>{{ title() }}</h1>
      <div class="stack"><ng-content /></div>
    </main>
  `,
})
export class AuthCard {
  readonly title = input.required<string>();
}
