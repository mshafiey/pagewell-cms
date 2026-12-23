import { DIALOG_DATA, DialogRef } from "@angular/cdk/dialog";
import { ChangeDetectionStrategy, Component, computed, inject, signal } from "@angular/core";
import { colourCode, formatCode } from "./code-colour";

export type CodeFile = { name: string; text: string };

const COLOUR = {
  "": "",
  tag: "text-code-tag",
  attr: "text-code-attr",
  str: "text-code-str",
  data: "text-code-data",
  note: "text-code-note italic",
  prop: "text-code-prop",
} as const;

/** One theme file, formatted and coloured, with Copy (32.9a; the prototype's code dialog). Read only. */
@Component({
  selector: "pw-code-dialog",
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class:
      "flex h-[min(80dvh,820px)] w-[min(860px,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-xl border border-code-line bg-code text-code-fg shadow-lg",
    role: "document",
  },
  template: `
    <div class="flex items-center gap-2 border-b border-code-line px-2.5 py-2 font-mono text-sm">
      <h2 [id]="titleId" class="me-auto truncate font-normal" dir="ltr">{{ file.name }}</h2>
      <span class="sr-only" aria-live="polite">{{ copied() ? "Copied" : "" }}</span>
      <button type="button" class="pw-press min-h-10 rounded-md border border-code-line bg-code-bar px-3" (click)="copy()">{{ copied() ? "Copied" : "Copy" }}</button>
      <button type="button" class="pw-press min-h-10 rounded-md border border-code-line bg-code-bar px-3" (click)="ref.close()">Close</button>
    </div>
    <pre class="m-0 flex-1 overflow-auto px-4 py-3.5 font-mono text-[13px] leading-relaxed [tab-size:2]" dir="ltr" tabindex="0" [attr.aria-labelledby]="titleId"><code>@for (b of bits(); track $index) {<span [class]="colour[b.kind]">{{ b.text }}</span>}</code></pre>
  `,
})
export class CodeDialog {
  protected readonly file = inject<CodeFile>(DIALOG_DATA);
  protected readonly ref = inject(DialogRef);
  protected readonly titleId = this.ref.config.ariaLabelledBy ?? "code-title";
  protected readonly colour = COLOUR;
  protected readonly copied = signal(false);
  protected readonly bits = computed(() =>
    colourCode(this.file.name, formatCode(this.file.name, this.file.text)),
  );

  /** The file as it is stored, so a person can give it back to the AI or keep it. */
  protected async copy(): Promise<void> {
    const done = await navigator.clipboard?.writeText(this.file.text).then(
      () => true,
      () => false,
    );
    this.copied.set(done === true);
  }
}
