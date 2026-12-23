import { DIALOG_DATA, DialogRef } from "@angular/cdk/dialog";
import { Component, inject, signal } from "@angular/core";
import { FormsModule } from "@angular/forms";
import type { ListType, Locale, MenuTarget } from "@pagewell/schemas";
import { perLanguage, siteLocales } from "../../shared/site-languages";
import { Button } from "../../shared/ui/button";
import { DialogFrame } from "../../shared/ui/dialog";
import { Control, FormField } from "../../shared/ui/form-field";
import { LinkOptionsStore } from "../links/link-options.store";
import { LinkPicker } from "../links/link-picker";
import { MediaStore, mediaUrl } from "../media/media.store";
import { MediaPicker } from "../media/media-picker";
import {
  ENTRY_FIELDS,
  type Entry,
  type EntryValues,
  hasWord,
  LINKED_LISTS,
  LIST_LABELS,
  maxLength,
  wordIn,
} from "./list-words";
import { WordsField } from "./words-field";

export interface ListEntryData {
  type: ListType;
  /** Null = a new one. */
  entry: Entry | null;
  save: (values: EntryValues) => Promise<string | null>;
}

/** Only so that a half email gets a clear answer here; the server checks it again. */
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** One entry of a list in every site language: its words, and for people a photo and the page they open. */
@Component({
  selector: "pw-list-entry",
  imports: [FormsModule, Button, Control, DialogFrame, FormField, LinkPicker, WordsField],
  template: `
    <pw-dialog [title]="data.entry ? labels.change : labels.add">
      <form id="list-entry" class="space-y-5" (ngSubmit)="save()">
        @if (isPerson) {
          <div class="flex items-center gap-3">
            @if (photoUrl(); as url) { <img [src]="url" alt="" class="size-16 rounded-xl object-cover" /> }
            <button pwButton type="button" variant="secondary" size="sm" (click)="pickPhoto()">{{ mediaId() ? "Change photo" : "Choose photo" }}</button>
            @if (mediaId()) { <button pwButton type="button" variant="ghost" size="sm" (click)="setPhoto(null)">Remove photo</button> }
          </div>
        }
        @for (f of fields.main; track f.key) {
          <pw-words-field [label]="f.label" [name]="f.key" [example]="f.example" [long]="!!f.long" [max]="max(f.key)" [values]="words[f.key]!" />
        }
        @if (fields.more.length > 0) {
          <details class="rounded-xl border border-border p-3" [open]="moreOpen">
            <summary class="cursor-pointer font-medium">More (optional)</summary>
            <div class="mt-3 space-y-5">
              @for (f of fields.more; track f.key) {
                <pw-words-field [label]="f.label" [name]="f.key" [example]="f.example" [long]="!!f.long" [max]="max(f.key)" [values]="words[f.key]!" />
              }
            </div>
          </details>
        }
        @if (data.type === 'reviews') {
          <pw-form-field label="Stars (optional)">
            <select pwSelect name="stars" [(ngModel)]="stars">
              <option [ngValue]="null">No stars</option>
              @for (n of [5, 4, 3, 2, 1]; track n) { <option [ngValue]="n">{{ n }}</option> }
            </select>
          </pw-form-field>
        }
        @if (isPerson) {
          <pw-form-field label="Email (optional)">
            <input pwInput type="email" dir="ltr" name="email" [(ngModel)]="email" />
          </pw-form-field>
        }
        @if (hasLink) {
          <pw-link-picker [value]="target()" (changed)="setTarget($event)" />
        }
        @if (error(); as e) { <p role="alert" class="text-danger">{{ e }}</p> }
      </form>
      <ng-container footer>
        <button pwButton variant="secondary" type="button" (click)="ref.close()">Cancel</button>
        <button pwButton type="submit" form="list-entry" [busy]="busy()">Save</button>
      </ng-container>
    </pw-dialog>
  `,
})
export class ListEntry {
  protected readonly data = inject<ListEntryData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<void>>(DialogRef);
  private readonly picker = inject(MediaPicker);
  private readonly media = inject(MediaStore);
  private readonly links = inject(LinkOptionsStore);
  protected readonly labels = LIST_LABELS[this.data.type];
  protected readonly fields = ENTRY_FIELDS[this.data.type];
  protected readonly isPerson = this.data.type === "people";
  protected readonly hasLink = LINKED_LISTS.has(this.data.type);
  protected readonly max = (field: string) => maxLength(this.data.type, field);
  private readonly allFields = [...this.fields.main, ...this.fields.more];
  protected readonly words: Record<string, Record<Locale, string>> = Object.fromEntries(
    this.allFields.map((f) => [
      f.key,
      perLanguage((l) => (this.data.entry ? wordIn(this.data.entry, l, f.key) : "")),
    ]),
  );
  /** Open when there is something in it already. */
  protected readonly moreOpen = this.fields.more.some((f) =>
    Object.values(this.words[f.key] ?? {}).some(Boolean),
  );
  protected readonly mediaId = signal(this.data.entry?.mediaId ?? null);
  protected readonly photoUrl = signal<string | null>(null);
  protected stars: number | null = this.data.entry?.stars ?? null;
  protected email = this.data.entry?.email ?? "";
  protected readonly target = signal<MenuTarget | null>(this.data.entry?.target ?? null);
  private newLink = false;
  protected readonly error = signal<string | null>(null);
  protected readonly busy = signal(false);

  constructor() {
    // Read again each time: a page or a phone saved since is offered (31.24 S3).
    if (this.hasLink) void this.links.load();
    const id = this.mediaId();
    if (id) void this.showPhoto(id);
  }

  protected setTarget(target: MenuTarget | null): void {
    this.target.set(target);
    this.newLink = true;
  }

  private async showPhoto(id: string): Promise<void> {
    const photo = await this.media.get(id).catch(() => null);
    if (photo && this.mediaId() === id) {
      this.photoUrl.set(mediaUrl(photo, photo.variants.includes(480) ? 480 : undefined));
    }
  }

  protected async pickPhoto(): Promise<void> {
    const photo = await this.picker.pick();
    if (photo) this.setPhoto(photo.id);
  }

  protected setPhoto(id: string | null): void {
    this.mediaId.set(id);
    this.photoUrl.set(null);
    if (id) void this.showPhoto(id);
  }

  private values(): EntryValues {
    const texts = Object.fromEntries(
      siteLocales().map((l) => [
        l,
        Object.fromEntries(this.allFields.map((f) => [f.key, this.words[f.key]?.[l] ?? ""])),
      ]),
    );
    const { newLink } = this;
    const target = this.target();
    // The hint of the old link says where that one went.
    if (newLink) for (const words of Object.values(texts)) words.linkLabel = "";
    return {
      texts,
      ...(newLink && { target }),
      ...(this.data.type === "reviews" && { stars: this.stars }),
      ...(this.isPerson && { mediaId: this.mediaId(), email: this.email.trim() || null }),
    };
  }

  protected async save(): Promise<void> {
    const values = this.values();
    const [main] = this.fields.main;
    if (!hasWord(values.texts ?? {}, main.key)) {
      return this.error.set(`Write “${main.label}” in at least one language.`);
    }
    if (this.isPerson && this.email.trim() && !EMAIL.test(this.email.trim())) {
      return this.error.set("Write the whole email, like anna@example.com.");
    }
    this.busy.set(true);
    const problem = await this.data.save(values);
    this.busy.set(false);
    if (problem) this.error.set(problem);
    else this.ref.close();
  }
}
