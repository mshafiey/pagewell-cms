import { ChangeDetectionStrategy, Component, inject, signal } from "@angular/core";
import { ActivatedRoute, Router } from "@angular/router";
import type { OAuthConsentPreview } from "@pagewell/schemas";
import { Api, ApiError, errorMessage } from "../core/api";
import { Auth } from "../core/auth";
import { AuthCard } from "../sign-in/auth-card";
import { type ConsentRequest, decideConsent, previewConsent } from "./consent.api";

/**
 * Where an AI app sends the person to ask for access (OAuth). Outside the shell on purpose: one card,
 * one question. Connecting needs a recent sign-in; the server checks it again on Allow.
 */
@Component({
  selector: "pw-consent",
  imports: [AuthCard],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <pw-auth-card title="Connect an AI app" icon="sparkle" tint="violet">
      @if (error(); as error) {
        <p role="alert" class="error">{{ error }}</p>
        <p class="muted">Nothing was connected. You can close this page.</p>
      } @else if (preview(); as p) {
        <p><strong dir="auto">{{ p.clientName }}</strong> wants to work on this site as
          <strong dir="auto">{{ auth.user()?.username }}</strong>.</p>
        <ul>
          <li>It can read content, create and edit drafts, and add photos to drafts.</li>
          <li>It can never publish, delete, or change settings or people.</li>
        </ul>
        <p>After you answer, you go back to <strong dir="ltr">{{ p.redirectHost }}</strong>.
          Allow only if you started this from that app.</p>
        @if (p.signInAgain) {
          <p class="muted">For your safety, sign in again before you connect an app. You come back here after.</p>
        }
        <div class="row">
          @if (p.signInAgain) {
            <button type="button" (click)="signInAgain()">Sign in again</button>
          } @else {
            <button type="button" [disabled]="busy()" (click)="decide(true)">Allow</button>
          }
          <button type="button" class="secondary" [disabled]="busy()" (click)="decide(false)">Cancel</button>
        </div>
      } @else {
        <p class="muted">Checking the request…</p>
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

  constructor() {
    previewConsent(this.api, this.request).then(
      (preview) => this.preview.set(preview),
      (err: unknown) => this.error.set(errorMessage(err, "This connection request is not valid.")),
    );
  }

  protected async decide(approve: boolean): Promise<void> {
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
