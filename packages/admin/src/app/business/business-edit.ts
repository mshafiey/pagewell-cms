import { ChangeDetectionStrategy, Component, inject, type OnInit, signal } from "@angular/core";
import { RouterLink } from "@angular/router";
import { dirOf } from "@pagewell/i18n";
import type { BusinessProfile, BusinessProfileView, Locale } from "@pagewell/schemas";
import { Api, ApiError, errorMessage, problemLines } from "../core/api";
import { Auth } from "../core/auth";
import { localeName } from "../core/locale-name";
import { mayManageSettings } from "../core/roles";
import { readLocales } from "../core/site-locales";
import type { HoldsWork } from "../core/unsaved.guard";
import type { Data } from "../forms/data-fields";
import { DataForm } from "../forms/data-form";
import { BOTH_SIDES } from "../forms/on-top-of";
import { editDraft, readBusiness, saveLive } from "./business.api";
import {
  DOCUMENT_FIELDS,
  DOCUMENTS,
  draftBody,
  editedProfile,
  goneDocuments,
  hasChanges,
  liveBody,
  type ProfileForm,
  problemPlace,
  profileClashLine,
  profileForm,
  profileOnTopOf,
  stampOf,
  TEXT_FIELDS,
} from "./profile-form";

const NOT_SAVED =
  "Not saved yet: the profile changed while you were writing. The form now shows the newest words with yours on top.";
const DRAFT_CAME =
  "Saved, and your AI saved a draft at the same moment. The form now shows that draft with your words on top.";

/**
 * A person changes Business and voice by hand: the AI's draft while one waits, else the live profile
 * (ADR 0073). When either changed since the form was filled, nothing is saved: the form shows the newer
 * words with this person's on top, to check and save again.
 */
@Component({
  selector: "pw-business-edit",
  imports: [RouterLink, DataForm],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { "(window:beforeunload)": "unsaved() && $event.preventDefault()" },
  styles: `
    summary {
      cursor: pointer;
      font-weight: 700;
      margin-block-end: 0.5rem;
    }
  `,
  template: `
    <p><a routerLink="/business">← Business and voice</a></p>
    <h1>Change Business and voice</h1>
    @if (form(); as form) {
      <p class="muted">
        @if (view()?.draft) {
          You change the draft from your AI assistant. The AI uses it after you approve it on the Business and voice screen.
        } @else {
          Your AI assistant uses these words as soon as you save. Visitors never see them.
        }
      </p>
      <form class="stack" (submit)="$event.preventDefault(); save()">
        @for (locale of locales(); track locale; let first = $first) {
          <details class="card" [open]="first" [attr.lang]="locale" [attr.dir]="dir(locale)">
            <summary lang="en">{{ name(locale) }}</summary>
            <pw-data-form [fields]="textFields" [value]="form[locale] ?? {}" (changed)="change(locale, $event)" />
          </details>
        }
        <details class="card">
          <summary>Documents</summary>
          <pw-data-form [fields]="documentFields" [value]="form[documents] ?? {}" (changed)="change(documents, $event)" />
        </details>
        <button type="submit" [disabled]="busy()">{{ view()?.draft ? "Save the draft" : "Save" }}</button>
      </form>
    } @else if (!error()) {
      <p class="muted">Loading…</p>
    }
    @if (notice()) { <p role="status" class="ok">{{ notice() }}</p> }
    @if (error()) {
      <div role="alert" class="error">
        <p>{{ error() }}</p>
        @if (problems().length) { <ul>@for (line of problems(); track line) { <li>{{ line }}</li> }</ul> }
      </div>
    }
  `,
})
export class BusinessEdit implements OnInit, HoldsWork {
  private readonly api = inject(Api);
  private readonly auth = inject(Auth);
  protected readonly textFields = TEXT_FIELDS;
  protected readonly documentFields = DOCUMENT_FIELDS;
  protected readonly documents = DOCUMENTS;
  /** The profile the form was filled from. */
  protected readonly view = signal<BusinessProfileView | null>(null);
  protected readonly locales = signal<Locale[]>([]);
  protected readonly form = signal<ProfileForm | null>(null);
  readonly unsaved = signal(false);
  protected readonly busy = signal(false);
  protected readonly notice = signal("");
  protected readonly error = signal("");
  protected readonly problems = signal<string[]>([]);
  private before: ProfileForm = {};

  protected readonly name = (locale: string) => localeName(locale);
  protected readonly dir = dirOf;

  async ngOnInit(): Promise<void> {
    if (!mayManageSettings(this.auth.user()?.role)) {
      this.error.set("An owner or admin changes this profile.");
      return;
    }
    try {
      const [locales, view] = await Promise.all([readLocales(this.api), readBusiness(this.api)]);
      this.locales.set(locales);
      this.fill(view);
      this.form.set(this.before);
    } catch (err) {
      this.error.set(errorMessage(err, "Could not load the profile."));
    }
  }

  protected change(group: string, data: Data): void {
    this.form.update((form) => ({ ...form, [group]: data }));
    this.unsaved.set(true);
    this.notice.set("");
  }

  protected async save(): Promise<void> {
    const sent = this.form();
    const seen = this.view();
    if (!sent || !seen) return;
    this.busy.set(true);
    this.notice.set("");
    this.error.set("");
    this.problems.set([]);
    try {
      await this.saveSeen(sent, seen);
    } catch (err) {
      this.error.set(errorMessage(err, "Could not save the profile."));
    } finally {
      this.busy.set(false);
    }
  }

  private async saveSeen(sent: ProfileForm, seen: BusinessProfileView): Promise<void> {
    if (!hasChanges(this.before, sent)) {
      this.unsaved.set(false);
      this.notice.set("Nothing changed.");
      return;
    }
    const gone = seen.draft ? goneDocuments(this.before, sent) : [];
    if (gone.length > 0) {
      this.error.set(
        `Not saved: a document of the draft keeps its title and cannot be removed yet (${gone.join(", ")}). Bring it back, or approve the draft first and then remove it.`,
      );
      return;
    }
    const now = await readBusiness(this.api);
    if (stampOf(now) !== stampOf(seen)) return this.takeNewer(now);
    const draftSeen = seen.draftUpdatedAt;
    const body = draftSeen ? draftBody(this.before, sent) : liveBody(sent);
    try {
      const saved = await (draftSeen ? editDraft(this.api, draftSeen, body) : saveLive(this.api, body));
      this.afterSave(sent, saved, !draftSeen);
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) return this.takeNewer(await readBusiness(this.api));
      this.problems.set(this.linesOf(err, body));
      throw err;
    }
  }

  private afterSave(sent: ProfileForm, saved: BusinessProfileView, toLive: boolean): void {
    if (toLive && saved.draft) {
      this.takeNewer(saved, DRAFT_CAME);
      return;
    }
    this.fill(saved);
    // Words typed while the save ran stay on the screen and still wait to be saved.
    this.form.update((form) =>
      form && form !== sent ? profileOnTopOf(this.before, sent, form).form : this.before,
    );
    this.unsaved.set(hasChanges(this.before, this.form() ?? {}));
    this.notice.set(
      saved.draft ? "The draft is saved. Approve it on the Business and voice screen." : "Saved.",
    );
  }

  /** The profile changed since the form was filled: its newer words, with this person's on top. */
  private takeNewer(now: BusinessProfileView, what = NOT_SAVED): void {
    const before = this.before;
    this.fill(now);
    const { form, both } = profileOnTopOf(this.before, before, this.form() ?? {});
    this.form.set(form);
    this.unsaved.set(hasChanges(this.before, form));
    this.error.set(`${what} Check them, then save again.${both.length > 0 ? BOTH_SIDES : ""}`);
    this.problems.set(both.map((clash) => profileClashLine(clash, this.name)));
  }

  private fill(view: BusinessProfileView): void {
    this.view.set(view);
    const profile = editedProfile(view);
    this.before = profileForm(profile, this.locales());
    // A language the site no longer has can still have words here.
    this.locales.update((all) => [...new Set([...all, ...profile.texts.map((text) => text.locale)])]);
  }

  private linesOf(err: unknown, sent: BusinessProfile): string[] {
    return problemLines(err, (path) => problemPlace(path, sent, this.name));
  }
}
