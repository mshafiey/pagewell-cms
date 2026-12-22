import { ChangeDetectionStrategy, Component, computed, inject, type OnInit, signal } from "@angular/core";
import { RouterLink } from "@angular/router";
import type { BusinessProfileView } from "@pagewell/schemas";
import { Api, ApiError, errorMessage } from "../core/api";
import { Auth } from "../core/auth";
import { localeName } from "../core/locale-name";
import { mayManageSettings } from "../core/roles";
import { approveDraft, discardDraft, readBusiness, sendBackDraft } from "./business.api";
import { draftGroups, profileGroups } from "./profile-parts";

const STATE = {
  new: "New",
  changed: "Changed",
  removed: "Not in the draft",
};

/**
 * Business and voice: what the AI knows about the business. The AI only drafts it; here an owner or
 * admin sees each change next to the live words and approves the draft, sends it back with a note or
 * discards it. Everyone else reads.
 */
@Component({
  selector: "pw-business",
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    section {
      margin-block-end: 1.5rem;
    }
    h2, h3 {
      font-size: 1.1rem;
      margin-block: 0.2rem;
    }
    dt {
      font-weight: 700;
    }
    dd {
      margin-inline-start: 0;
      margin-block-end: 0.75rem;
      white-space: pre-line;
      overflow-wrap: anywhere;
    }
    .mark {
      color: var(--ok);
      font-weight: 400;
    }
    .mark.removed {
      color: var(--danger);
    }
  `,
  template: `
    <h1>Business and voice</h1>
    <p class="muted">What your AI assistant knows about the business and how it should sound. Visitors never see it.</p>
    @if (notice()) { <p role="status" class="ok">{{ notice() }}</p> }
    @if (error()) { <p role="alert" class="error">{{ error() }}</p> }
    @if (view(); as v) {
      @if (v.draftUpdatedAt; as seen) {
        <section class="card stack" aria-labelledby="draft-title">
          <h2 id="draft-title">Draft from your AI assistant</h2>
          @if (v.draftSentBack !== undefined) {
            <p class="muted">You sent it back with this note. It waits for the AI.</p>
            <p dir="auto">“{{ v.draftSentBack }}”</p>
          }
          @for (group of draft(); track group.locale) {
            <h3>{{ title(group.locale) }}</h3>
            <dl>
              @for (part of group.parts; track part.label) {
                <dt>{{ part.label }}
                  @if (part.state !== "same") { <span class="mark" [class.removed]="part.state === 'removed'">{{ state[part.state] }}</span> }
                </dt>
                @if (part.lines.length) { <dd dir="auto" [attr.lang]="group.locale">{{ part.lines.join("\\n") }}</dd> }
                @if (part.live.length && part.state !== "same") {
                  <dd class="muted"><span>Live now:</span><br /><span dir="auto" [attr.lang]="group.locale">{{ part.live.join("\\n") }}</span></dd>
                }
              }
            </dl>
          }
          @if (mayAnswer()) {
            <p class="muted">Approve replaces the whole live profile with this draft.</p>
            <label class="field">Note, if you send it back
              <textarea rows="2" maxlength="1000" [value]="note()" (input)="note.set($any($event.target).value)"></textarea>
            </label>
            @if (discarding()) {
              <p>The draft is deleted. The live profile stays as it is.</p>
              <div class="row">
                <button type="button" [disabled]="busy()" (click)="discard(seen)">Yes, discard the draft</button>
                <button type="button" class="secondary" (click)="discarding.set(false)">Cancel</button>
              </div>
            } @else {
              <div class="row">
                <button type="button" [disabled]="busy()" (click)="approve(seen)">Approve</button>
                <button type="button" class="secondary" [disabled]="busy()" (click)="sendBack(seen)">Send back</button>
                <button type="button" class="secondary" [disabled]="busy()" (click)="discarding.set(true)">Discard</button>
                <a routerLink="/business/edit">Change it by hand</a>
              </div>
            }
          } @else {
            <p class="muted">An owner or admin answers this draft.</p>
          }
        </section>
      }
      <section class="card stack" aria-labelledby="live-title">
        <h2 id="live-title">Live profile</h2>
        @for (group of live(); track group.locale) {
          <h3>{{ title(group.locale) }}</h3>
          <dl>
            @for (part of group.parts; track part.label) {
              <dt>{{ part.label }}</dt>
              <dd dir="auto" [attr.lang]="group.locale">{{ part.lines.join("\\n") }}</dd>
            }
          </dl>
        } @empty {
          <p class="muted">Empty. Ask your connected AI assistant to interview you: it writes a draft for you to approve here.</p>
        }
        @if (mayAnswer()) {
          @if (v.draft) {
            <p class="muted">To change these words, answer the draft first.</p>
          } @else {
            <p><a routerLink="/business/edit">Change it by hand</a></p>
          }
        }
      </section>
    } @else if (!error()) {
      <p class="muted">Loading…</p>
    }
  `,
})
export class Business implements OnInit {
  private readonly api = inject(Api);
  private readonly auth = inject(Auth);
  protected readonly state = STATE;
  protected readonly view = signal<BusinessProfileView | null>(null);
  protected readonly live = computed(() => profileGroups(this.view()?.live ?? { texts: [], documents: [] }));
  protected readonly draft = computed(() => {
    const view = this.view();
    return view?.draft ? draftGroups(view.draft, view.live) : [];
  });
  protected readonly mayAnswer = computed(() => mayManageSettings(this.auth.user()?.role));
  protected readonly note = signal("");
  protected readonly discarding = signal(false);
  protected readonly busy = signal(false);
  protected readonly notice = signal("");
  protected readonly error = signal("");

  protected readonly title = (locale: string | null) => (locale === null ? "Documents" : localeName(locale));

  ngOnInit(): void {
    void this.run(() => readBusiness(this.api), "", "Could not load the profile.");
  }

  protected approve(seen: string): Promise<void> {
    return this.run(
      () => approveDraft(this.api, seen),
      "Approved. Your AI assistant uses it from now on.",
      "Could not approve the draft.",
    );
  }

  protected async sendBack(seen: string): Promise<void> {
    const note = this.note().trim();
    if (!note) {
      this.notice.set("");
      this.error.set("Write a note first, so the AI knows what to change.");
      return;
    }
    await this.run(
      () => sendBackDraft(this.api, seen, note),
      "Sent back. The AI sees your note.",
      "Could not send the draft back.",
    );
  }

  protected discard(seen: string): Promise<void> {
    return this.run(
      () => discardDraft(this.api, seen),
      "The draft is discarded.",
      "Could not discard the draft.",
    );
  }

  /** Every call answers with the whole view, so the screen always shows what the server holds. */
  private async run(call: () => Promise<BusinessProfileView>, done: string, failure: string): Promise<void> {
    this.busy.set(true);
    this.notice.set("");
    this.error.set("");
    try {
      this.view.set(await call());
      this.note.set("");
      this.notice.set(done);
    } catch (err) {
      this.error.set(errorMessage(err, failure));
      // The AI saved a newer draft meanwhile: show that one, so the person checks it before answering.
      if (err instanceof ApiError && err.status === 409) await this.refresh();
    } finally {
      this.discarding.set(false);
      this.busy.set(false);
    }
  }

  /** Best effort: when it fails, the error that led here stays on the screen. */
  private async refresh(): Promise<void> {
    await readBusiness(this.api).then(
      (view) => this.view.set(view),
      () => {},
    );
  }
}
