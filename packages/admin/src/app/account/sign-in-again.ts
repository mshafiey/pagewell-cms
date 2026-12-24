import { ChangeDetectionStrategy, Component, computed, inject, input } from "@angular/core";
import { Auth } from "../core/auth";
import { Button } from "../shared/ui/button";
import { type OpenSession, signedInLongAgo } from "./account.api";

/** Shown when this sign-in is too old for the server to let the person give somebody (also themself) a way in. */
@Component({
  selector: "pw-sign-in-again",
  imports: [Button],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: block;
    }
    :host:empty {
      display: none;
    }
  `,
  template: `
    @if (needed()) {
      <div class="space-y-3 rounded-xl bg-surface p-4 shadow-sm sm:p-5">
        <p>{{ to() }}, sign in again first. This keeps the website safe if you left a computer open.</p>
        <button pwButton type="button" (click)="signInAgain()">Sign in again</button>
      </div>
    }
  `,
})
export class SignInAgain {
  private readonly auth = inject(Auth);
  readonly sessions = input.required<readonly OpenSession[]>();
  /** What it is needed for, like "To invite someone". */
  readonly to = input.required<string>();
  protected readonly needed = computed(() => signedInLongAgo(this.sessions(), Date.now()));

  protected signInAgain(): void {
    void this.auth.signOut();
  }
}
