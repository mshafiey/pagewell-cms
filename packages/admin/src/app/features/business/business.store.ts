import { Injectable, inject, signal } from "@angular/core";
import type { AiNote, BusinessProfile, BusinessProfileView, CreateAiNoteInput } from "@pagewell/schemas";
import { firstValueFrom } from "rxjs";
import { ApiError } from "../../core/api";
import { ApiClient } from "../../core/api-client";

/** Business and voice (ADR 0097): the live profile, the one AI draft, and the notes waiting for the AI. */
@Injectable({ providedIn: "root" })
export class BusinessStore {
  private readonly api = inject(ApiClient);
  readonly view = signal<BusinessProfileView | null>(null);
  readonly notes = signal<AiNote[]>([]);
  /** Notes the AI (or a person) marked done; `null` until asked for. */
  readonly doneNotes = signal<AiNote[] | null>(null);
  readonly error = signal<string | null>(null);

  async load(): Promise<void> {
    this.error.set(null);
    try {
      const [view, notes] = await Promise.all([
        firstValueFrom(this.api.get<BusinessProfileView>("business")),
        firstValueFrom(this.api.get<{ items: AiNote[] }>("ai-notes?status=open")),
      ]);
      this.view.set(view);
      this.notes.set(notes.items);
    } catch {
      this.error.set("Could not load Business and voice.");
    }
  }

  /** Approve and discard name the draft shown, so a newer AI draft is never applied unseen (409 → reload). */
  approve(): Promise<void> {
    return this.draftAction("business/draft/approve");
  }

  discard(): Promise<void> {
    return this.draftAction("business/draft/discard");
  }

  /** 24.11: back to the AI with a note. Nothing goes live; the draft stays until the AI saves it again. */
  async sendBack(note: string): Promise<void> {
    const draftUpdatedAt = this.view()?.draftUpdatedAt;
    const body = { draftUpdatedAt, note };
    this.view.set(await firstValueFrom(this.api.post<BusinessProfileView>("business/draft/send-back", body)));
  }

  async save(profile: BusinessProfile): Promise<void> {
    this.view.set(await firstValueFrom(this.api.put<BusinessProfileView>("business", profile)));
  }

  /** "Edit first": a person changes the draft shown before approving (409 if the AI saved a newer one). */
  async saveDraft(part: BusinessProfile): Promise<void> {
    const draftUpdatedAt = this.view()?.draftUpdatedAt;
    this.view.set(
      await firstValueFrom(this.api.put<BusinessProfileView>("business/draft", { draftUpdatedAt, part })),
    );
  }

  async addNote(input: CreateAiNoteInput): Promise<void> {
    const note = await firstValueFrom(this.api.post<AiNote>("ai-notes", input));
    this.notes.set([...this.notes(), note]);
  }

  async removeNote(id: string): Promise<void> {
    await firstValueFrom(this.api.delete(`ai-notes/${id}`));
    this.notes.set(this.notes().filter((n) => n.id !== id));
    this.doneNotes.update((list) => list?.filter((n) => n.id !== id) ?? null);
  }

  async loadDoneNotes(): Promise<void> {
    const done = await firstValueFrom(this.api.get<{ items: AiNote[] }>("ai-notes?status=done"));
    this.doneNotes.set(done.items);
  }

  /** A person says "this is handled": the AI no longer starts with the note. */
  async markNoteDone(id: string): Promise<void> {
    const note = await firstValueFrom(this.api.post<AiNote>(`ai-notes/${id}/done`));
    this.notes.set(this.notes().filter((n) => n.id !== id));
    this.doneNotes.update((list) => (list ? [note, ...list] : null));
  }

  private async draftAction(path: string): Promise<void> {
    const draftUpdatedAt = this.view()?.draftUpdatedAt;
    if (!draftUpdatedAt) return;
    try {
      this.view.set(await firstValueFrom(this.api.post<BusinessProfileView>(path, { draftUpdatedAt })));
    } catch (err) {
      const changed = err instanceof ApiError && err.status === 409;
      if (changed) await this.load();
      this.error.set(changed ? "Your AI changed the draft. Check it again." : "Could not save. Try again.");
    }
  }
}
