import { ChangeDetectionStrategy, Component, input } from "@angular/core";
import { Icon, type IconName } from "./icon";
import { Tile, type Tint } from "./tile";

/**
 * Full-page frame for the signed-out pages (sign in, setup, password, AI consent): soft background, one centred card with a
 * colour line-icon tile and the `h1`. Fills the phone width.
 * `<pw-auth-card title="Sign in" icon="user">…form…</pw-auth-card>`
 */
@Component({
  selector: "pw-auth-card",
  imports: [Icon, Tile],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: "pw-kit block min-h-dvh bg-hero-gradient px-4 py-10 sm:py-20" },
  template: `
    <main class="mx-auto w-full rounded-2xl border border-border bg-surface p-5 shadow-sm sm:p-7" [class.max-w-sm]="!wide()" [class.max-w-lg]="wide()">
      <p class="mb-5 flex items-center gap-2 text-sm font-bold text-fg">
        <span class="grid size-7 place-items-center rounded-md bg-brand-gradient text-white" aria-hidden="true">P</span>
        Pagewell
      </p>
      <pw-tile [tint]="tint()" size="lg" class="mb-4"><pw-icon [name]="icon()" /></pw-tile>
      <h1 class="mb-4 text-2xl font-bold tracking-tight text-fg">{{ title() }}</h1>
      <div class="space-y-4"><ng-content /></div>
    </main>
  `,
})
export class AuthCard {
  readonly title = input.required<string>();
  readonly icon = input<IconName>("lock");
  readonly tint = input<Tint>("indigo");
  readonly wide = input(false);
}
