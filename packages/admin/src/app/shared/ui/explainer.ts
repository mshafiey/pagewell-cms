import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from "@angular/core";
import { Auth } from "../../core/auth";
import { FOCUS_RING } from "./focus";
import { IconButton } from "./icon-button";

const key = (userId: string, id: string) => `pw.explainer.${userId}.${id}`;

function readClosed(k: string): boolean {
  try {
    return globalThis.localStorage?.getItem(k) === "closed";
  } catch {
    return false;
  }
}

function writeClosed(k: string, closed: boolean): void {
  try {
    if (closed) globalThis.localStorage?.setItem(k, "closed");
    else globalThis.localStorage?.removeItem(k);
  } catch {
    // Private mode: the card simply opens again next time.
  }
}

/**
 * "What is this?" card that starts every new feature screen (phase 16): open on the first visit, closable,
 * the closed state is kept per account in this browser. Closed, it leaves a small "What is this?" button.
 * `<pw-explainer id="business"> <p>…</p> </pw-explainer>`
 */
@Component({
  selector: "pw-explainer",
  imports: [IconButton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (open()) {
      <section class="mb-4 rounded-xl bg-primary-soft p-4 text-sm text-primary-soft-fg sm:p-5" [attr.aria-labelledby]="id() + '-what'">
        <div class="mb-2 flex items-center justify-between gap-3">
          <h2 [id]="id() + '-what'" class="font-semibold">What is this?</h2>
          <button pwIconButton label="Close" size="sm" class="-me-2" (click)="toggle(false)">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>
        <div class="grid gap-2 text-fg"><ng-content /></div>
      </section>
    } @else {
      <button type="button" class="pw-press mb-4 rounded-sm text-sm font-medium text-primary underline {{ focusRing }} hover:no-underline" (click)="toggle(true)">What is this?</button>
    }
  `,
})
export class Explainer {
  readonly id = input.required<string>();
  private readonly auth = inject(Auth);
  private readonly storageKey = computed(() => key(this.auth.user()?.userId ?? "anon", this.id()));
  private readonly closed = signal<boolean | null>(null);
  protected readonly focusRing = FOCUS_RING;
  protected readonly open = computed(() => !(this.closed() ?? readClosed(this.storageKey())));

  protected toggle(open: boolean): void {
    this.closed.set(!open);
    writeClosed(this.storageKey(), !open);
  }
}
