import { ChangeDetectionStrategy, Component, computed, inject, signal } from "@angular/core";
import type { BusinessProfile, Locale } from "@pagewell/schemas";
import { ApiError } from "../../core/api";
import { Auth } from "../../core/auth";
import { Running } from "../../shared/running";
import { languageLabel, mainLocale } from "../../shared/site-languages";
import { Badge } from "../../shared/ui/badge";
import { Button } from "../../shared/ui/button";
import { ConfirmService } from "../../shared/ui/confirm-dialog";
import { UiDialog } from "../../shared/ui/dialog";
import { Explainer } from "../../shared/ui/explainer";
import { PageHeader } from "../../shared/ui/page-header";
import { Segmented } from "../../shared/ui/segmented";
import { SettingsStore } from "../settings/settings.store";
import { BusinessStore } from "./business.store";
import { BusinessCards } from "./business-cards";
import { EditPartDialog, NoteDialog } from "./business-dialogs";
import { BusinessDraft } from "./business-draft";
import { toFormValue, withPart } from "./business-edit";
import { BusinessEmpty } from "./business-empty";
import { BusinessNotes } from "./business-notes";
import { isEmptyProfile, type Part, textFor } from "./business-parts";

@Component({
  selector: "pw-business-page",
  host: { class: "pw-kit block" },
  imports: [
    Badge,
    Button,
    BusinessCards,
    BusinessDraft,
    BusinessEmpty,
    BusinessNotes,
    Explainer,
    PageHeader,
    Segmented,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: "./business-page.html",
})
export class BusinessPage {
  protected readonly store = inject(BusinessStore);
  private readonly settings = inject(SettingsStore);
  private readonly dialog = inject(UiDialog);
  private readonly confirm = inject(ConfirmService);
  private readonly auth = inject(Auth);
  private readonly role = computed(() => this.auth.user()?.role);
  /** Edit, approve and notes are owner/admin only (the API is the real guard). */
  protected readonly canManage = computed(() => this.role() === "owner" || this.role() === "admin");
  protected readonly manual = signal(false);
  protected readonly editingDraft = signal(false);

  protected readonly locales = computed(() => this.settings.settings()?.locales ?? [mainLocale()]);
  protected readonly localeOptions = computed(() =>
    this.locales().map((id) => ({ id, label: languageLabel(id) })),
  );
  /** The language picked here, else the site's default (settings may load after the page). */
  private readonly chosen = signal<Locale | null>(null);
  protected readonly locale = computed(
    () => this.chosen() ?? this.settings.settings()?.defaultLocale ?? mainLocale(),
  );
  protected readonly view = this.store.view;
  protected readonly state = computed(() => {
    const v = this.view();
    if (!v) return "loading";
    if (v.draft) return "draft";
    return isEmptyProfile(v.live) && !this.manual() ? "empty" : "view";
  });

  constructor() {
    void this.store.load();
    if (!this.settings.settings()) void this.settings.load();
  }

  protected setLocale(id: string): void {
    this.chosen.set(id as Locale);
  }

  protected readonly running = new Running();

  protected async approve(): Promise<void> {
    await this.running.run("approve", () => this.store.approve());
    this.editingDraft.set(false);
  }

  protected async discard(): Promise<void> {
    const ok = await this.confirm.ask({
      title: "Discard the draft",
      message: "What your AI wrote is gone, and the profile in use stays as it is. This cannot be undone.",
      confirmLabel: "Discard",
      danger: true,
    });
    if (!ok) return;
    await this.running.run("discard", () => this.store.discard());
    this.editingDraft.set(false);
  }

  /** Edit one card of the live profile, or of the draft while "Edit first" is on. */
  protected editPart(part: Part, onDraft: boolean): void {
    const v = this.view();
    const profile = onDraft ? v?.draft : v?.live;
    if (!profile) return;
    const value = toFormValue(textFor(profile, this.locale()), part);
    this.dialog
      .open<string>(EditPartDialog, { part, value })
      .closed.subscribe((next) => next !== undefined && void this.savePart(profile, part, next, onDraft));
  }

  private async savePart(profile: BusinessProfile, part: Part, value: string, onDraft: boolean) {
    const next = withPart(profile, this.locale(), part, value);
    try {
      // The draft gets only this language's part; the server lays it over the draft (nothing is removed).
      if (onDraft)
        await this.store.saveDraft({
          texts: next.texts.filter((t) => t.locale === this.locale()),
          documents: [],
        });
      else await this.store.save(next);
    } catch (err) {
      const changed = err instanceof ApiError && err.status === 409;
      if (changed) await this.store.load();
      this.store.error.set(
        changed
          ? "Your AI changed the draft. Check it again."
          : "Could not save. Check the text and try again.",
      );
    }
  }

  /** Titles are unique (schema), so the title names one document. */
  protected async removeDocument(title: string): Promise<void> {
    const live = this.view()?.live;
    if (!live) return;
    const ok = await this.confirm.ask({
      title: "Remove this document",
      message: `Remove "${title}"? Your AI will no longer read it. This cannot be undone.`,
      confirmLabel: "Remove",
      danger: true,
    });
    if (!ok) return;
    const next = { ...live, documents: live.documents.filter((d) => d.title !== title) };
    this.store.save(next).catch(() => this.store.error.set("Could not remove the document."));
  }

  protected async removeNote(id: string): Promise<void> {
    const ok = await this.confirm.ask({
      title: "Remove this note",
      message: "Remove this note? Your AI will not see it. This cannot be undone.",
      confirmLabel: "Remove",
      danger: true,
    });
    if (ok) this.store.removeNote(id).catch(() => this.store.error.set("Could not remove the note."));
  }

  protected markNoteDone(id: string): void {
    this.store.markNoteDone(id).catch(() => this.store.error.set("Could not mark the note as done."));
  }

  protected showDoneNotes(): void {
    this.store.loadDoneNotes().catch(() => this.store.error.set("Could not load the done notes."));
  }

  protected writeNote(): void {
    this.dialog.open<string>(NoteDialog).closed.subscribe((text) => {
      if (text)
        void this.store
          .addNote({ text, targetType: "profile" })
          .catch(() => this.store.error.set("Could not save the note."));
    });
  }
}
