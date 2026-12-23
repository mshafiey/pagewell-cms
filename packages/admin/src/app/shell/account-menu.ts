import {
  ChangeDetectionStrategy,
  Component,
  computed,
  type ElementRef,
  inject,
  viewChild,
} from "@angular/core";
import { RouterLink } from "@angular/router";
import { signOutEverywhere } from "../account/account.api";
import { Api } from "../core/api";
import { Auth } from "../core/auth";
import { ColorMode } from "../core/color-mode";
import { Icon } from "../shared/icon";

/** What the account button of the shell opens (`popovertarget="account-menu"`): my account, light or dark, sign out. */
@Component({
  selector: "pw-account-menu",
  imports: [RouterLink, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    div {
      position: fixed;
      inset: auto;
      inset-block-end: 5.5rem;
      inset-inline-start: 1.375rem;
      min-inline-size: 13rem;
      margin: 0;
      padding: 0.375rem;
      border: 0;
      border-radius: var(--radius-lg);
      background: var(--surface);
      color: var(--fg);
      box-shadow: var(--shadow-lg);
    }
    a,
    button {
      display: flex;
      align-items: center;
      gap: 0.625rem;
      inline-size: 100%;
      min-block-size: 2.5rem;
      padding-inline: 0.625rem;
      border-radius: var(--radius-md);
      color: var(--fg);
      font-weight: 500;
      text-decoration: none;
    }
    a:hover,
    button:hover {
      background: var(--hover);
    }
    @media (max-width: 64rem) {
      div {
        inset-block: 4rem auto;
        inset-inline: auto 0.875rem;
      }
    }
  `,
  template: `
    <div #menu popover id="account-menu">
      <a routerLink="/account" (click)="close()"><pw-icon name="user" />My account</a>
      <button type="button" class="plain" (click)="colors.toggle(); close()"><pw-icon name="moon" />{{ other() }}</button>
      <button type="button" class="plain" (click)="signOut()"><pw-icon name="logout" />Sign out</button>
      <button type="button" class="plain" (click)="everywhere()"><pw-icon name="logout" />Sign out everywhere</button>
    </div>
  `,
})
export class AccountMenu {
  private readonly api = inject(Api);
  private readonly auth = inject(Auth);
  protected readonly colors = inject(ColorMode);
  protected readonly other = computed(() => (this.colors.mode() === "dark" ? "Light mode" : "Dark mode"));
  private readonly menu = viewChild.required<ElementRef<HTMLElement>>("menu");

  protected close(): void {
    this.menu().nativeElement.hidePopover();
  }

  protected signOut(): void {
    void this.auth.signOut();
  }

  protected async everywhere(): Promise<void> {
    await signOutEverywhere(this.api);
    this.auth.expire();
  }
}
