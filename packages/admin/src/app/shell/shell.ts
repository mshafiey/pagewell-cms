import {
  ChangeDetectionStrategy,
  Component,
  computed,
  type ElementRef,
  effect,
  inject,
  untracked,
  viewChild,
} from "@angular/core";
import { RouterLink, RouterLinkActive, RouterOutlet } from "@angular/router";
import { InstalledApps } from "../apps/installed-apps";
import { Auth } from "../core/auth";
import { mayReadMessages } from "../core/roles";
import { Site } from "../core/site";
import { ApprovalsStore } from "../features/approvals/approvals.store";
import { NewMessages } from "../messages/new-messages";
import { SampleStore } from "../sample/sample.store";
import { SampleBanner } from "../sample/sample-banner";
import { Icon } from "../shared/icon";
import { liveSiteUrl } from "../shared/live-site";
import { Button } from "../shared/ui/button";
import { AccountMenu } from "./account-menu";
import { mainNav, phoneBar, systemNav } from "./nav";
import { type NavCount, NavLinks } from "./nav-links";

/**
 * The signed-in frame around the current screen. A computer has the floating menu on the left; a phone has
 * the site's name on top, a floating menu below with a button for something new, and every screen under "More".
 */
@Component({
  selector: "pw-shell",
  imports: [RouterOutlet, RouterLink, RouterLinkActive, AccountMenu, Button, Icon, NavLinks, SampleBanner],
  // Somebody else may have signed in from another tab: all tabs share one session.
  host: { "(window:focus)": "auth.check().catch(ignore)" },
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: "./shell.css",
  template: `
    <aside>
      <a class="site" routerLink="/">
        <span class="mark" aria-hidden="true">{{ site.name().charAt(0) }}</span>
        <strong dir="auto">{{ site.name() }}</strong>
      </a>
      <a class="view" [href]="website" target="_blank" rel="noopener" aria-label="View site"><pw-icon name="external" /></a>
      <nav aria-label="Main">
        @for (group of main(); track group.label) {
          @if (group.label) { <p class="group">{{ group.label }}</p> }
          <pw-nav-links [items]="group.items" [counts]="counts()" />
        }
      </nav>
      <nav aria-label="System" class="system">
        <pw-nav-links class="quiet" [items]="system()" [counts]="counts()" />
      </nav>
      <button type="button" class="plain account" popovertarget="account-menu" [attr.aria-label]="'Account menu: ' + auth.user()?.username">
        <span class="avatar" aria-hidden="true">{{ auth.user()?.username?.charAt(0) }}</span>
        <span class="who"><b>{{ auth.user()?.username }}</b><small>{{ auth.user()?.role }}</small></span>
        <pw-icon name="chevrons" />
      </button>
    </aside>

    <div class="page">
      <header>
        <a class="site" routerLink="/">
          <span class="mark" aria-hidden="true">{{ site.name().charAt(0) }}</span>
          <strong dir="auto">{{ site.name() }}</strong>
        </a>
        <a class="view" [href]="website" target="_blank" rel="noopener" aria-label="View site"><pw-icon name="external" /></a>
        <button type="button" class="plain account" popovertarget="account-menu" [attr.aria-label]="'Account menu: ' + auth.user()?.username">
          <span class="avatar" aria-hidden="true">{{ auth.user()?.username?.charAt(0) }}</span>
        </button>
      </header>
      <main>
        @if (auth.busy()) {
          <p role="status" class="pw-kit mb-3 flex flex-wrap items-center gap-3 rounded-lg bg-warning-soft p-3 text-sm text-warning-soft-fg">
            The server is busy, try again.
            <button pwButton variant="secondary" type="button" (click)="auth.check().catch(ignore)">Try again</button>
          </p>
        }
        <pw-sample-banner />
        <router-outlet />
      </main>
    </div>

    <nav aria-label="Tabs" class="dock">
      <div>
        @for (tab of phone().tabs; track tab.path) {
          <a class="press" [routerLink]="tab.path" routerLinkActive="active" #link="routerLinkActive" [routerLinkActiveOptions]="{ exact: !!tab.exact }" ariaCurrentWhenActive="page" [attr.aria-label]="tab.label">
            <pw-icon [name]="tab.icon" />
            @if (link.isActive) { <span>{{ tab.label }}</span> }
          </a>
        }
        <button type="button" class="plain" [attr.aria-label]="phone().all.label" (click)="openMore()"><pw-icon [name]="phone().all.icon" /></button>
      </div>
      <a class="new press" [routerLink]="phone().add.path" [attr.aria-label]="phone().add.label"><pw-icon name="plus" /></a>
    </nav>

    <dialog #more aria-labelledby="more-title" (click)="closeMore($event)">
      <div class="sheet">
        <div class="top">
          <h2 id="more-title">{{ phone().all.label }}</h2>
          <button type="button" class="plain" aria-label="Close" (click)="more.close()"><pw-icon name="close" /></button>
        </div>
        <nav aria-label="All screens">
          @for (group of main(); track group.label) {
            @if (group.label) { <p class="group">{{ group.label }}</p> }
            <pw-nav-links [items]="group.items" [counts]="counts()" />
          }
          <p class="group">System</p>
          <pw-nav-links [items]="system()" [counts]="counts()" />
        </nav>
      </div>
    </dialog>

    <pw-account-menu />
  `,
})
export class Shell {
  protected readonly website = liveSiteUrl();
  protected readonly auth = inject(Auth);
  protected readonly ignore = () => false;
  protected readonly site = inject(Site);
  protected readonly sample = inject(SampleStore);
  private readonly apps = inject(InstalledApps);
  private readonly newMessages = inject(NewMessages);
  private readonly waiting = inject(ApprovalsStore);
  private readonly sheet = viewChild.required<ElementRef<HTMLDialogElement>>("more");
  protected readonly main = computed(() => mainNav(this.auth.user()?.role, this.apps.list()));
  protected readonly system = computed(() => systemNav(this.auth.user()?.role, this.apps.list()));
  protected readonly phone = computed(() => phoneBar(this.apps.list()));
  protected readonly counts = computed<Record<string, NavCount>>(() => ({
    "/approvals": { count: this.waiting.list()?.items.length ?? 0, what: "waiting" },
    "/messages": { count: this.newMessages.total(), what: "new" },
  }));

  constructor() {
    // When it is known who is signed in: at once, or after a busy server answers again.
    effect(() => {
      if (!this.auth.user()?.userId) return;
      untracked(() => {
        void this.site.load();
        void this.waiting.load();
        void this.sample.load();
        // The menu works without the apps' links and without the numbers if they cannot load.
        this.apps.load().catch(() => {});
        if (mayReadMessages(this.auth.user()?.role)) this.newMessages.load().catch(() => {});
      });
    });
  }

  protected openMore(): void {
    this.sheet().nativeElement.showModal();
  }

  /** A click on a link or beside the sheet closes it. */
  protected closeMore(event: Event): void {
    const sheet = this.sheet().nativeElement;
    if (event.target === sheet || (event.target as Element).closest("a")) sheet.close();
  }
}
