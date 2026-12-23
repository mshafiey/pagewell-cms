import { computed, Injectable, inject, signal } from "@angular/core";
import type { SiteChange, SiteDraftPart, SiteDraftStep, ThemeView } from "@pagewell/schemas";
import { firstValueFrom } from "rxjs";
import { ApiClient } from "../core/api-client";
import { type ApplyChoice, type ApplyData, ApplyDialog } from "./apply-dialog";
import { UiDialog } from "./ui/dialog";

/** The test preview of the whole website (ADR 0122), shared by the editor and the Lists screen. */
export interface DraftState {
  parts: SiteDraftPart[];
  /** Newest first. */
  steps: SiteDraftStep[];
  /** The last times somebody applied, newest first: "go back" brings the website before one into the preview. */
  applied: { id: string; createdBy: string; createdAt: string }[];
  canApply: boolean;
}
export const DRAFT = "site-draft";
/** The step, and the new `rev` of each changed part. */
export type ChangeResult = { step: string; seen: Record<string, string> };

@Injectable({ providedIn: "root" })
export class SiteDraftStore {
  private readonly api = inject(ApiClient);
  private readonly dialog = inject(UiDialog);
  readonly draft = signal<DraftState | null>(null);
  /** Changed parts that visitors do not see yet: one line each in "Apply these changes?" (31.25). */
  readonly waiting = computed(() => this.draft()?.parts.length ?? 0);
  readonly applyLabel = computed(() =>
    this.waiting() === 0 ? "Apply to website" : `Apply to website (${this.waiting()})`,
  );
  /** The step "Undo" takes back. */
  readonly last = computed(() => this.draft()?.steps.find((s) => !s.undone) ?? null);
  /** The step "Redo" brings back: the one undone last. */
  readonly next = computed(
    () =>
      this.draft()
        ?.steps.filter((s) => s.undone)
        .at(-1) ?? null,
  );

  /** The steps, newest first, and the parts that wait now: what the Apply dialog and the AI bar list. */
  readonly applyData = computed<ApplyData>(() => {
    const draft = this.draft();
    return { steps: draft?.steps ?? [], parts: draft?.parts ?? [] };
  });
  /** The AI step whose bar the owner closed with "Keep testing" (this session). A newer AI step shows it again. */
  readonly aiBarClosed = signal<string | null>(null);

  /** The newest question to the server: an answer to an older one is dropped. */
  private asked = 0;

  /** Returns its own answer: the signal may still wait for a newer one. */
  async load(): Promise<DraftState> {
    const mine = ++this.asked;
    const draft = await firstValueFrom(this.api.get<DraftState>(DRAFT));
    if (mine === this.asked) this.draft.set(draft);
    return draft;
  }

  /** `seen`: the version of each part the person saw, so nobody overwrites what they did not see. */
  readonly change = (changes: SiteChange[], seen: Record<string, string>) =>
    this.post<ChangeResult>("changes", { changes, seen });
  readonly undo = (step: string) => this.post<void>("undo", { step });
  readonly redo = (step: string) => this.post<void>("redo", { step });
  readonly apply = (step: string) => this.post<void>("apply", { step });
  /** Every change of the preview (or of one part), as one step that Undo takes back. */
  readonly throwAway = (key?: string) => this.post<void>("throw-away", key ? { key } : {});
  /** The website before an Apply comes back into the preview, as one step (32.9a). */
  readonly goBack = (applied: string) => this.post<void>("go-back", { applied });
  /** The theme with its code and its issues (32.9a). */
  readonly theme = () => firstValueFrom(this.api.get<ThemeView>(`${DRAFT}/theme`));

  private post<T = unknown>(what: string, body: object): Promise<T> {
    return firstValueFrom(this.api.post<T>(`${DRAFT}/${what}`, body));
  }

  /** Everything in the test preview goes live, so the question names all of it (31.16). */
  async askToApply(): Promise<{ apply: string } | "throw" | null> {
    const step = this.last();
    if (!step) return null;
    const ref = this.dialog.open<ApplyChoice, ApplyData>(ApplyDialog, this.applyData());
    const choice = await firstValueFrom(ref.closed);
    return choice === "apply" ? { apply: step.id } : choice === "throw" ? "throw" : null;
  }
}
