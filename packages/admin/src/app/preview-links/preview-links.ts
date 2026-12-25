import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  type OnInit,
  signal,
} from "@angular/core";
import type { GuestAnswer, PreviewLink } from "@pagewell/schemas";
import { Api, errorMessage } from "../core/api";
import { dateAndTime } from "../core/dates";
import { localeName } from "../core/locale-name";
import {
  createPreviewLink,
  DECISION_LABEL,
  keepLocale,
  listGuestAnswers,
  listPreviewLinks,
  type PreviewTarget,
  previewAddress,
  revokePreviewLink,
} from "./preview-links.api";

// Types only from `@pagewell/schemas`: a value import would bundle Zod into the admin. The server checks
// the days again (1 to 30, `PREVIEW_LINK_MAX_DAYS`).
/** The server's `PREVIEW_LINK_DEFAULT_DAYS`. */
const DEFAULT_DAYS = 7;

/** How long a new link lasts: whole options, never text built from pieces. */
const EXPIRY = [
  { days: 1, label: "1 day" },
  { days: 3, label: "3 days" },
  { days: 7, label: "7 days" },
  { days: 14, label: "14 days" },
  { days: 30, label: "30 days" },
] as const;

/**
 * "Share preview link": a secret address that shows this draft to someone who is not signed in. The
 * address is shown once, right after it is made; the list shows the links that still work, each with
 * "Revoke". A link also ends when the draft is published, trashed or deleted (ADR 0041, 0061). With "Ask for an answer"
 * the guest may also approve the draft or ask for changes, once; their answers are listed below (ADR 0061).
 */
@Component({
  selector: "pw-preview-links",
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="card stack" aria-labelledby="share-title">
      <h2 id="share-title">Share preview link</h2>
      <p class="muted">Anyone with the link can see this draft until it ends. Search engines never see it.</p>
      <div class="row">
        @if (locales().length > 1) {
          <label class="field">Language
            <select (change)="picked.set($any($event.target).value)">
              @for (l of locales(); track l) { <option [value]="l" [selected]="l === locale()">{{ name(l) }}</option> }
            </select>
          </label>
        }
        <label class="field">Link works for
          <select (change)="days.set(+$any($event.target).value)">
            @for (o of expiry; track o.days) { <option [value]="o.days" [selected]="o.days === days()">{{ o.label }}</option> }
          </select>
        </label>
      </div>
      @if (mayAsk()) {
        <label class="field"><input type="checkbox" [checked]="ask()" (change)="ask.set($any($event.target).checked)" /> Ask for an answer: the guest can approve it or ask for changes, once.</label>
      }
      <button type="button" [disabled]="busy()" (click)="share()">Share preview link</button>
      @if (made(); as address) {
        <label class="field">Copy this link now. It is shown only once.
          <input readonly dir="ltr" [value]="address" (focus)="$any($event.target).select()" />
        </label>
        <button type="button" class="secondary" (click)="copy(address)">Copy link</button>
      }
      @if (links().length) {
        <table>
          <thead><tr><th>Language</th><th>Ends</th><th>Answer</th><th></th></tr></thead>
          <tbody>
            @for (link of links(); track link.id) {
              <tr>
                <td>{{ name(link.locale) }}</td>
                <td><time [attr.datetime]="link.expiresAt">{{ when(link.expiresAt) }}</time></td>
                <td>{{ link.asksAnswer ? "Asked" : "No" }}</td>
                <td><button type="button" class="secondary" [disabled]="busy()" (click)="revoke(link)">Revoke</button></td>
              </tr>
            }
          </tbody>
        </table>
      } @else {
        <p class="muted">No preview links are open.</p>
      }
      @if (answers().length) {
        <h3>Answers from guests</h3>
        <ul class="stack">
          @for (a of answers(); track a.id) {
            <li>
              <strong>{{ decision[a.decision] }}</strong>
              <time class="muted" [attr.datetime]="a.answeredAt"> {{ when(a.answeredAt) }}</time>
              @if (a.note) { <p dir="auto" [style.white-space]="'pre-line'">{{ a.note }}</p> }
            </li>
          }
        </ul>
        @if (moreAnswers()) { <p class="muted">Only the newest 50 answers are shown.</p> }
      }
      @if (notice()) { <p role="status" class="ok">{{ notice() }}</p> }
      @if (error()) { <p role="alert" class="error">{{ error() }}</p> }
    </section>
  `,
})
export class PreviewLinks implements OnInit {
  private readonly api = inject(Api);
  readonly target = input.required<PreviewTarget>();
  /** The draft's languages; the first is chosen first. */
  readonly locales = input.required<readonly string[]>();
  /** False: the guest looks at a change of something live, and is asked nothing about it (ADR 0061). */
  readonly mayAsk = input(true);
  protected readonly expiry = EXPIRY;
  protected readonly days = signal<number>(DEFAULT_DAYS);
  /** The language the person chose; `locale` follows the `locales` input (a draft saved in another one). */
  protected readonly picked = signal("");
  protected readonly locale = computed(() => keepLocale(this.locales(), this.picked()));
  protected readonly decision = DECISION_LABEL;
  protected readonly ask = signal(false);
  protected readonly links = signal<PreviewLink[]>([]);
  /** Shown as text only (interpolation): a guest's note never becomes HTML. */
  protected readonly answers = signal<GuestAnswer[]>([]);
  protected readonly moreAnswers = signal(false);
  protected readonly made = signal("");
  protected readonly busy = signal(false);
  protected readonly notice = signal("");
  protected readonly error = signal("");

  protected readonly name = (locale: string) => localeName(locale);
  protected readonly when = dateAndTime;

  ngOnInit(): void {
    void this.run(() => this.reload(), "Could not load the preview links.");
  }

  protected share(): Promise<void> {
    return this.run(async () => {
      const { path } = await createPreviewLink(
        this.api,
        this.target(),
        this.locale(),
        this.days(),
        this.mayAsk() && this.ask(),
      );
      this.made.set(previewAddress(path));
      await this.reload();
    }, "Could not make a preview link.");
  }

  protected async copy(address: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(address);
      this.notice.set("Link copied.");
    } catch {
      this.error.set("Could not copy. Select the link and copy it by hand.");
    }
  }

  protected revoke(link: PreviewLink): Promise<void> {
    return this.run(async () => {
      await revokePreviewLink(this.api, link.id);
      this.made.set("");
      await this.reload();
      this.notice.set("The link no longer works.");
    }, "Could not revoke the link.");
  }

  private async reload(): Promise<void> {
    const [links, { answers, more }] = await Promise.all([
      listPreviewLinks(this.api, this.target()),
      listGuestAnswers(this.api, this.target()),
    ]);
    this.links.set(links);
    this.answers.set(answers);
    this.moreAnswers.set(more);
  }

  private async run(action: () => Promise<void>, failure: string): Promise<void> {
    this.busy.set(true);
    this.notice.set("");
    this.error.set("");
    try {
      await action();
    } catch (err) {
      this.error.set(errorMessage(err, failure));
    } finally {
      this.busy.set(false);
    }
  }
}
