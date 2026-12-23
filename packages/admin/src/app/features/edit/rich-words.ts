import { DIALOG_DATA, DialogRef } from "@angular/cdk/dialog";
import { Component, inject, signal } from "@angular/core";
import type { RichTextDoc } from "@pagewell/schemas";
import { Button } from "../../shared/ui/button";
import { DialogFrame } from "../../shared/ui/dialog";
import { RichTextEditor } from "../posts/rich-text-editor";

export interface RichWordsData {
  title: string;
  doc: RichTextDoc;
}

/** A text with headings, lists or photos, written in a window of its own: the panel is too small for it. */
@Component({
  selector: "pw-rich-words",
  imports: [Button, DialogFrame, RichTextEditor],
  template: `
    <pw-dialog [title]="data.title">
      <pw-rich-text-editor [value]="data.doc" [label]="data.title" (changed)="doc.set($event)" />
      <ng-container footer>
        <button pwButton variant="secondary" type="button" (click)="ref.close()">Cancel</button>
        <button pwButton type="button" (click)="ref.close(doc())">Save</button>
      </ng-container>
    </pw-dialog>
  `,
})
export class RichWords {
  protected readonly data = inject<RichWordsData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<RichTextDoc>>(DialogRef);
  protected readonly doc = signal(this.data.doc);
}
