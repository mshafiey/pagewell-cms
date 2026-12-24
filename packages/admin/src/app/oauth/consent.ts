import { ChangeDetectionStrategy, Component, inject, signal } from "@angular/core";
import { ActivatedRoute, Router } from "@angular/router";
import type { OAuthConsentPreview } from "@pagewell/schemas";
import { Api, ApiError, errorMessage } from "../core/api";
import { Auth } from "../core/auth";
import { AuthCard } from "../shared/ui/auth-card";
import { Button } from "../shared/ui/button";
import { type ConsentRequest, decideConsent, previewConsent } from "./consent.api";

/**
 * Where an AI app sends the person to ask for access (OAuth). Outside the shell on purpose: one card,
 * one question. Connecting needs a recent sign-in; the server checks it again on Allow.
 */
@Component({
  selector: "pw-consent",
  imports: [AuthCard, Button],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <pw-auth-card title="Connect an AI app" icon="sparkle" tint="violet" [wide]="true">
      @if (error(); as err) {
        <p role="alert" class="mb-2 text-danger">{{ err }}</p>
        <p class="text-fg-muted">Nothing was connected. You can close this page.</p>
      } @else if (preview(); as p) {
        <p class="mb-3">
          <strong dir="auto">{{ p.clientName }}</strong> wants to work on this site as you
          (<span dir="ltr">{{ auth.user()?.email ?? auth.user()?.username }}</span>).
        </p>
        <ul class="mb-3 list-disc ps-5">
          <li>It can read content, create and edit drafts, and add media to drafts.</li>
          <li>It can never publish, delete, or change settings or users.</li>
        </ul>
        <p class="mb-4">
          After you allow, you are sent back to <strong dir="ltr">{{ p.redirectHost }}</strong>.
          Allow only if you started this from that app. You can disconnect it later in My account.
        </p>
        @if (p.signInAgain) {
          <p class="mb-4 text-fg-muted">
            For your safety, sign in again before you connect an app. You come back to this page after.
          </p>
        }
        <div class="flex flex-wrap gap-2">
          @if (p.signInAgain) {
            <button pwButton type="button" (click)="signInAgain()">Sign in again</button>
          } @else {
            <button pwButton type="button" [disabled]="(busy() && !allowing()) || !auth.user()" [busy]="busy() && allowing()" (click)="decide(true)">Allow</button>
          }
          <button pwButton type="button" variant="secondary" [disabled]="busy() && allowing()" [busy]="busy() && !allowing()" (click)="decide(false)">Cancel</button>
        </div>
      } @else {
        <p class="text-fg-muted">Checking the request…</p>
      }
    </pw-auth-card>
  `,
})
export class Consent {
  private readonly api = inject(Api);
  private readonly router = inject(Router);
  protected readonly auth = inject(Auth);
  private readonly request: ConsentRequest = { ...inject(ActivatedRoute).snapshot.queryParams };
  protected readonly preview = signal<OAuthConsentPreview | null>(null);
  protected readonly error = signal("");
  protected readonly busy = signal(false);
  /** Which button started the call: Allow (true) or Cancel. */
  protected readonly allowing = signal(false);

  constructor() {
    previewConsent(this.api, this.request).then(
      (preview) => this.preview.set(preview),
      (err: unknown) => this.error.set(errorMessage(err, "This connection request is not valid.")),
    );
  }

  protected async decide(approve: boolean): Promise<void> {
    this.allowing.set(approve);
    this.busy.set(true);
    try {
      location.assign(await decideConsent(this.api, this.request, approve));
    } catch (err) {
      // The sign-in may have got too old while the page was open: ask again, then offer "Sign in again".
      const recheck = approve && err instanceof ApiError && err.status === 403;
      const preview = recheck ? await previewConsent(this.api, this.request).catch(() => null) : null;
      if (preview?.signInAgain) this.preview.set(preview);
      else this.error.set(errorMessage(err, "Could not finish the connection."));
      this.busy.set(false);
    }
  }

  /** A new sign-in makes a fresh session; sign-in brings the person back to this same request. */
  protected signInAgain(): void {
    void this.router.navigate(["/login"], { queryParams: { next: this.router.url } });
  }
}
