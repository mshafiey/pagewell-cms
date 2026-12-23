import { DIALOG_DATA, DialogRef } from "@angular/cdk/dialog";
import { Component, inject, signal } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { perLanguage, siteLocales } from "../../shared/site-languages";
import { Button } from "../../shared/ui/button";
import { DialogFrame } from "../../shared/ui/dialog";
import { hasWord, type TextsInput, wordIn } from "./list-words";
import { WordsField } from "./words-field";

export interface ListNameData {
  title: string;
  example: string;
  texts: readonly object[];
  /** Saves; the answer is what went wrong, or null. */
  save: (texts: TextsInput) => Promise<string | null>;
}

/** Name and short text of a list, in every site language. */
@Component({
  selector: "pw-list-name",
  imports: [FormsModule, Button, DialogFrame, WordsField],
  template: `
    <pw-dialog [title]="data.title">
      <form id="list-name" class="space-y-5" (ngSubmit)="save()">
        <pw-words-field label="Name of the list" name="name" [example]="data.example" [max]="160" [values]="name" />
        <pw-words-field label="Short text under the name (optional)" name="text" [long]="true" [max]="300" [values]="text" />
        @if (error(); as e) { <p role="alert" class="text-danger">{{ e }}</p> }
      </form>
      <ng-container footer>
        <button pwButton variant="secondary" type="button" (click)="ref.close()">Cancel</button>
        <button pwButton type="submit" form="list-name" [busy]="busy()">Save</button>
      </ng-container>
    </pw-dialog>
  `,
})
export class ListName {
  protected readonly data = inject<ListNameData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<void>>(DialogRef);
  protected readonly name = perLanguage((l) => wordIn(this.data, l, "name"));
  protected readonly text = perLanguage((l) => wordIn(this.data, l, "text"));
  protected readonly error = signal<string | null>(null);
  protected readonly busy = signal(false);

  protected async save(): Promise<void> {
    const texts: TextsInput = Object.fromEntries(
      siteLocales().map((l) => [l, { name: this.name[l], text: this.text[l] }]),
    );
    if (!hasWord(texts, "name")) return this.error.set("Give the list a name in at least one language.");
    this.busy.set(true);
    const problem = await this.data.save(texts);
    this.busy.set(false);
    if (problem) this.error.set(problem);
    else this.ref.close();
  }
}
