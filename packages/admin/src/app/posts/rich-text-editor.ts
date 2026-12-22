import {
  ChangeDetectionStrategy,
  Component,
  type ElementRef,
  effect,
  input,
  output,
  signal,
  ViewEncapsulation,
  viewChild,
} from "@angular/core";
import type { RichTextDoc, RichTextNode } from "@pagewell/schemas";
import { linkAddress } from "./link-address";
import { nodesToDoc } from "./rich-text-from-dom";
import { docToNodes } from "./rich-text-to-dom";

type Tool = { label: string; command: string; value?: string };

const TOOLS: readonly Tool[] = [
  { label: "Text", command: "formatBlock", value: "p" },
  { label: "Heading", command: "formatBlock", value: "h2" },
  { label: "Small heading", command: "formatBlock", value: "h3" },
  { label: "Bold", command: "bold" },
  { label: "Italic", command: "italic" },
  { label: "Bullets", command: "insertUnorderedList" },
  { label: "Numbers", command: "insertOrderedList" },
  { label: "Quote", command: "formatBlock", value: "blockquote" },
  { label: "Undo", command: "undo" },
];

/** Plain text → one paragraph per line; empty lines only part them. */
const plainDoc = (text: string): RichTextDoc => ({
  type: "doc",
  content: text
    .split(/\r?\n/)
    .filter((line) => line.trim())
    .map((line): RichTextNode => ({ type: "paragraph", content: [{ type: "text", text: line }] })),
});

/**
 * A visual editor for rich text, on the browser's own editing (ADR 0067). It gives `changed` a new doc
 * after each change; a part it cannot edit stays as a box and is kept whole.
 */
@Component({
  selector: "pw-rich-text-editor",
  changeDetection: ChangeDetectionStrategy.OnPush,
  // The text's elements are made by the browser, so component-scoped styles would not reach them.
  encapsulation: ViewEncapsulation.None,
  styles: `
    pw-rich-text-editor {
      display: block;
    }
    pw-rich-text-editor .text {
      margin-block-start: 0.5rem;
      min-block-size: 12rem;
      padding: 0.8rem;
      border: 1px solid var(--border);
      border-radius: var(--radius);
      background: var(--surface);
      white-space: pre-wrap;
      overflow-wrap: anywhere;
    }
    pw-rich-text-editor .text blockquote {
      margin-inline: 0;
      padding-inline-start: 1rem;
      border-inline-start: 3px solid var(--border);
    }
    pw-rich-text-editor .text pre {
      white-space: pre-wrap;
    }
    pw-rich-text-editor [data-part] {
      margin-block: 0.8rem;
      padding: 0.8rem;
      border: 1px dashed var(--border);
      border-radius: var(--radius);
      color: var(--muted);
    }
    pw-rich-text-editor .row button {
      padding-inline: 0.7rem;
      font-size: 0.85rem;
    }
  `,
  template: `
    <div class="row" role="group" aria-label="Text tools">
      @for (tool of tools; track tool.label) {
        <button type="button" class="secondary" (mousedown)="$event.preventDefault()" (click)="use(tool)">{{ tool.label }}</button>
      }
      <button type="button" class="secondary" (mousedown)="$event.preventDefault()" (click)="startLink()">Link</button>
    </div>
    @if (linking()) {
      <div class="row">
        <label class="field">Link address
          <input #address dir="ltr" placeholder="https://" (keydown.enter)="$event.preventDefault(); addLink(address.value)" />
        </label>
        <button type="button" (click)="addLink(address.value)">Add link</button>
        <button type="button" class="secondary" (click)="linking.set(false)">Cancel</button>
      </div>
    }
    @if (problem()) { <p role="alert" class="error">{{ problem() }}</p> }
    <div #text class="text" contenteditable="true" role="textbox" aria-multiline="true" [attr.aria-label]="label()"
      (input)="read()" (paste)="paste($event)" (drop)="$event.preventDefault()"></div>
  `,
})
export class RichTextEditor {
  readonly doc = input.required<RichTextDoc>();
  readonly label = input.required<string>();
  readonly changed = output<RichTextDoc>();
  protected readonly tools = TOOLS;
  protected readonly linking = signal(false);
  protected readonly problem = signal("");
  private readonly area = viewChild.required<ElementRef<HTMLElement>>("text");
  private readonly address = viewChild<ElementRef<HTMLElement>>("address");
  /** The doc on the screen: writing it again would move the person's cursor. */
  private shown: RichTextDoc | null = null;
  /** Where the link goes: the address field takes the selection away from the text. */
  private linkRange: Range | null = null;

  constructor() {
    effect(() => this.address()?.nativeElement.focus());
    effect(() => {
      const doc = this.doc();
      if (doc === this.shown) return;
      this.shown = doc;
      this.area().nativeElement.replaceChildren(...docToNodes(doc, document));
    });
  }

  protected use({ command, value }: Tool): void {
    // The browser keeps a quote around its lines when their format changes, so "Text" takes it off first.
    if (value === "p" && this.isInside("blockquote")) this.run("outdent");
    this.run(command, value);
  }

  protected startLink(): void {
    const selection = getSelection();
    const range = selection?.rangeCount ? selection.getRangeAt(0) : null;
    const inText = range && this.area().nativeElement.contains(range.commonAncestorContainer);
    if (!inText || range.collapsed) {
      this.problem.set("Select the words for the link first.");
      return;
    }
    this.problem.set("");
    this.linkRange = range.cloneRange();
    this.linking.set(true);
  }

  protected addLink(raw: string): void {
    const href = linkAddress(raw);
    if (!href || !this.linkRange) {
      this.problem.set("Write a full address like https://example.com, or a page like /about.");
      return;
    }
    this.problem.set("");
    this.linking.set(false);
    getSelection()?.setBaseAndExtent(
      this.linkRange.startContainer,
      this.linkRange.startOffset,
      this.linkRange.endContainer,
      this.linkRange.endOffset,
    );
    this.run("createLink", href);
  }

  /**
   * Pasted HTML goes through rich text, so only what a post may hold gets in. `DOMParser` makes a
   * separate document that runs no script and loads nothing.
   */
  protected paste(event: ClipboardEvent): void {
    event.preventDefault();
    const plain = event.clipboardData?.getData("text/plain") ?? "";
    const html = event.clipboardData?.getData("text/html");
    if (this.isInside("pre")) {
      this.run("insertText", plain);
      return;
    }
    const doc = html
      ? nodesToDoc(new DOMParser().parseFromString(html, "text/html").body.childNodes)
      : plainDoc(plain);
    const [first, ...rest] = docToNodes(doc, document);
    if (!first) return;
    const holder = document.createElement("div");
    // One paragraph is pasted into the line the cursor is in.
    if (rest.length === 0 && first.nodeName === "P") holder.append(...first.childNodes);
    else holder.append(first, ...rest);
    this.run("insertHTML", holder.innerHTML);
  }

  protected read(): void {
    this.shown = nodesToDoc(this.area().nativeElement.childNodes);
    this.changed.emit(this.shown);
  }

  private isInside(selector: string): boolean {
    const at = getSelection()?.anchorNode;
    const el = at instanceof Element ? at : at?.parentElement;
    const found = el?.closest(selector);
    return !!found && this.area().nativeElement.contains(found);
  }

  /** `execCommand` is old but every browser has it, and it is the only way that keeps undo working. */
  private run(command: string, value?: string): void {
    this.area().nativeElement.focus();
    document.execCommand("defaultParagraphSeparator", false, "p");
    document.execCommand("styleWithCSS", false, "false");
    document.execCommand(command, false, value);
  }
}
