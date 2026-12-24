import { DIALOG_DATA, DialogRef } from "@angular/cdk/dialog";
import { ChangeDetectionStrategy, Component, computed, inject, signal } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { RouterLink } from "@angular/router";
import type { Media, MediaUse } from "@pagewell/schemas";
import { LOCALE_LABELS } from "../../shared/content";
import { siteLocales } from "../../shared/site-languages";
import { Button } from "../../shared/ui/button";
import { ConfirmService } from "../../shared/ui/confirm-dialog";
import { DialogFrame } from "../../shared/ui/dialog";
import { Control, FormField } from "../../shared/ui/form-field";
import { MediaStore } from "./media.store";
import { type AltDraft, altErrors, altToDraft, draftToAlt } from "./media-alt";
import { deleteMessage, useKind, useLink } from "./media-delete";

const ALT_FIELDS = `
  @for (l of locales(); track l) {
    <pw-form-field [label]="'Describe the photo (' + labels[l] + ')'" [required]="l === locales()[0]" [error]="errors()[l]"
      [hint]="l === locales()[0] ? 'For people who cannot see it, and for search engines.' : ''">
      <input pwInput dir="auto" [ngModel]="alt()[l]" (ngModelChange)="setAlt(l, $event)" />
    </pw-form-field>
  }`;

abstract class AltForm {
  /** The site's languages, main one first: only its text is required (22.11). */
  protected readonly locales = siteLocales;
  protected readonly labels = LOCALE_LABELS;
  protected readonly alt = signal<AltDraft>(altToDraft([]));
  protected readonly errors = signal<Record<string, string>>({});
  protected readonly busy = signal(false);
  protected readonly failure = signal<string | null>(null);

  protected setAlt(locale: string, value: string): void {
    this.alt.update((a) => ({ ...a, [locale]: value }));
  }

  /** Shows the missing-alt errors and returns true when the draft can be saved. */
  protected valid(): boolean {
    this.errors.set(altErrors(this.alt()));
    return Object.keys(this.errors()).length === 0;
  }
}

@Component({
  selector: "pw-media-upload",
  imports: [FormsModule, Button, Control, DialogFrame, FormField],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <pw-dialog title="Upload file">
      <div class="space-y-3">
        <pw-form-field label="Files" [hint]="fileHint()" [required]="true" [error]="fileError()">
          <input pwInput type="file" multiple accept="image/jpeg,image/png,image/webp,image/avif,application/pdf" (change)="pick($event)" />
        </pw-form-field>
        @if (files().length < 2) { ${ALT_FIELDS} }
        @if (failure()) { <p role="alert" class="text-danger">{{ failure() }}</p> }
      </div>
      <ng-container footer>
        <button pwButton variant="secondary" (click)="ref.close()">Cancel</button>
        <button pwButton [busy]="busy()" (click)="submit()">Upload</button>
      </ng-container>
    </pw-dialog>
  `,
})
export class MediaUpload extends AltForm {
  private readonly store = inject(MediaStore);
  protected readonly ref = inject<DialogRef<Media>>(DialogRef);
  protected readonly files = signal<File[]>([]);
  protected readonly fileHint = computed(() =>
    this.files().length > 1
      ? `${this.files().length} files. Open each one afterwards to describe it.`
      : "Images are resized in your browser before upload.",
  );
  protected readonly fileError = signal<string | undefined>(undefined);

  protected pick(event: Event): void {
    this.files.set([...((event.target as HTMLInputElement).files ?? [])]);
    this.fileError.set(undefined);
  }

  protected async submit(): Promise<void> {
    const [first] = this.files();
    const isOne = this.files().length < 2;
    const okAlt = !isOne || this.valid();
    this.fileError.set(first ? undefined : "Choose a file.");
    if (!okAlt || !first) return;
    this.busy.set(true);
    this.failure.set(null);
    try {
      let media: Media | undefined;
      // One after the other. What is uploaded leaves the list, so a second try sends only the rest.
      for (const file of this.files()) {
        media = await this.store.upload(file, isOne ? draftToAlt(this.alt()) : []);
        this.files.update((all) => all.filter((f) => f !== file));
      }
      this.ref.close(media);
    } catch {
      this.failure.set("Upload failed. Check the file type and size (images up to 5 MB, PDFs up to 10 MB).");
      this.busy.set(false);
    }
  }
}

/** 24.12: the words of the approved photo screen (`docs/design/phase-24/media-photo.html`). */
export const MEDIA_TEXT = {
  version: "The new file takes the place of this one everywhere it is used. Posts and pages need no change.",
  name: "Only you and your AI see the name. Use it to find the file: “the Frankfurt rally photo”.",
  badName: "Use letters, numbers, spaces and . _ ( ) - in the name.",
  badVersion: "Could not use this file. Choose the same kind of file (a photo for a photo, a PDF for a PDF).",
};

@Component({
  selector: "pw-media-edit",
  imports: [FormsModule, Button, Control, DialogFrame, FormField, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <pw-dialog [title]="media().filename">
      <div class="space-y-3">
        <div>
          <input #file type="file" class="sr-only" tabindex="-1" aria-hidden="true" [accept]="accept" (change)="newVersion($event)" />
          <button pwButton variant="secondary" type="button" [busy]="replacing()" [disabled]="busy() && !replacing()" (click)="file.click()">Upload a new version</button>
          <p class="mt-1 text-xs text-fg-muted">{{ text.version }}</p>
        </div>
        <pw-form-field label="Name" [hint]="text.name" [error]="nameError()">
          <input pwInput dir="auto" [ngModel]="name()" (ngModelChange)="name.set($event)" maxlength="200" />
        </pw-form-field>
        ${ALT_FIELDS}
        <section aria-labelledby="media-used-in" data-testid="media-used-in">
          <h3 id="media-used-in" class="text-sm font-semibold">Used in</h3>
          @if (usage(); as u) {
            <ul class="mt-1 flex flex-col gap-1 text-sm">
              @for (use of u; track $index) {
                <li>
                  @if (linkOf(use); as to) {
                    <a [routerLink]="to.path" [queryParams]="to.query" (click)="ref.close()" class="font-medium text-primary hover:underline" dir="auto">{{ use.name || "No title" }}</a>
                  } @else { <span class="font-medium" dir="auto">{{ use.name }}</span> }
                  <span class="text-fg-muted">{{ kindOf(use) }}</span>
                </li>
              } @empty { <li class="text-fg-muted">Not used yet.</li> }
            </ul>
          } @else {
            <p class="mt-1 text-sm text-fg-muted">{{ usageFailed() ? "Could not load where it is used." : "Loading…" }}</p>
          }
        </section>
        @if (failure()) { <p role="alert" class="text-danger">{{ failure() }}</p> }
      </div>
      <ng-container footer>
        <button pwButton variant="ghost" class="me-auto text-danger" [disabled]="busy() && !removing()" [busy]="removing()" (click)="remove()">Delete</button>
        <button pwButton variant="secondary" (click)="ref.close()">Cancel</button>
        <button pwButton [disabled]="removing() || replacing()" [busy]="busy() && !removing() && !replacing()" (click)="save()">Save</button>
      </ng-container>
    </pw-dialog>
  `,
})
export class MediaEdit extends AltForm {
  private readonly store = inject(MediaStore);
  /** The file on screen: a new version changes it while the dialog is open. */
  protected readonly media = signal(inject<Media>(DIALOG_DATA));
  protected readonly ref = inject<DialogRef<Media>>(DialogRef);
  private readonly confirm = inject(ConfirmService);
  protected readonly text = MEDIA_TEXT;
  protected readonly name = signal(this.media().filename);
  protected readonly nameError = signal<string | undefined>(undefined);
  /** A photo takes a photo, a PDF takes a PDF. */
  protected readonly accept =
    this.media().mimeType === "application/pdf"
      ? "application/pdf"
      : "image/jpeg,image/png,image/webp,image/avif";
  protected readonly usage = signal<MediaUse[] | null>(null);
  protected readonly linkOf = useLink;
  protected readonly kindOf = useKind;
  protected readonly usageFailed = signal(false);
  /** The delete runs (not the save): that button shows busy. */
  protected readonly removing = signal(false);
  protected readonly replacing = signal(false);

  constructor() {
    super();
    this.alt.set(altToDraft(this.media().alt));
    this.store
      .usage(this.media().id)
      .then((u) => this.usage.set(u))
      .catch(() => this.usageFailed.set(true));
  }

  protected async save(): Promise<void> {
    const name = this.name().trim();
    this.nameError.set(name ? undefined : "Give the file a name.");
    if (!this.valid() || !name) return;
    this.busy.set(true);
    this.failure.set(null);
    try {
      const input = { alt: draftToAlt(this.alt()), filename: name };
      this.ref.close(await this.store.updateAlt(this.media().id, input));
    } catch {
      this.failure.set("Could not save. Check the name and the descriptions.");
      this.nameError.set(MEDIA_TEXT.badName);
      this.busy.set(false);
    }
  }

  /** 24.12: the picked file takes the place of this one at once; the dialog stays open. */
  protected async newVersion(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    this.busy.set(true);
    this.replacing.set(true);
    this.failure.set(null);
    try {
      this.media.set(await this.store.replace(this.media().id, file));
    } catch {
      this.failure.set(MEDIA_TEXT.badVersion);
    }
    this.busy.set(false);
    this.replacing.set(false);
  }

  /** Asks first, and names where the file is used: there is no trash for files. */
  protected async remove(): Promise<void> {
    this.busy.set(true);
    this.removing.set(true);
    this.failure.set(null);
    try {
      const message = deleteMessage(this.media(), await this.store.usage(this.media().id));
      if (
        await this.confirm.ask({ title: "Delete this file", message, confirmLabel: "Delete", danger: true })
      ) {
        await this.store.remove(this.media().id);
        this.ref.close();
        return;
      }
    } catch {
      this.failure.set("Could not delete this file.");
    }
    this.busy.set(false);
    this.removing.set(false);
  }
}
