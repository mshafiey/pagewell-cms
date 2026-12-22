import {
  ChangeDetectionStrategy,
  Component,
  computed,
  type ElementRef,
  effect,
  inject,
  input,
  output,
  signal,
  ViewEncapsulation,
  viewChild,
} from "@angular/core";
import { EMBED_NAMES, embedFromLink, type Media, type RichTextDoc } from "@pagewell/schemas";
import { Api } from "../core/api";
import { thumbnailUrl } from "../media/media.api";
import { PhotoPicker } from "../media/photo-picker";
import { showPictures } from "./box-pictures";
import { linkAddress } from "./link-address";
import { nodesToDoc, plainDoc } from "./rich-text-from-dom";
import { describePhoto, docToNodes, partBox, partOf } from "./rich-text-to-dom";
import { PANELS, type Panel, TOOLS, type Tool } from "./rich-text-tools";

/**
 * A visual editor for rich text, on the browser's own editing (ADR 0067). It gives `changed` a new doc
 * after each change. Photos and players are boxes in the text; a part it cannot edit is a box kept whole.
 */
@Component({
  selector: "pw-rich-text-editor",
  imports: [PhotoPicker],
  changeDetection: ChangeDetectionStrategy.OnPush,
  // The text's elements are made by the browser, so component-scoped styles would not reach them.
  encapsulation: ViewEncapsulation.None,
  styleUrl: "./rich-text-editor.css",
  template: `
    <div class="row" role="group" aria-label="Text tools">
      @for (tool of tools; track tool.label) {
        <button type="button" class="secondary" (mousedown)="$event.preventDefault()" (click)="use(tool)">{{ tool.label }}</button>
      }
      @for (p of panels; track p.panel) {
        <button type="button" class="secondary" (mousedown)="$event.preventDefault()" (click)="openPanel(p.panel)">{{ p.label }}</button>
      }
    </div>
    @if (panel() === "photos") {
      <pw-photo-picker [many]="true" (picked)="addPhotos($event)" (closed)="panel.set(null)" />
    } @else if (panel()) {
      <div class="row">
        <label class="field">{{ panel() === "link" ? "Link address" : "Address of the video or audio" }}
          <input #address dir="ltr" placeholder="https://" (keydown.enter)="$event.preventDefault(); add(address.value)" />
        </label>
        <button type="button" (click)="add(address.value)">{{ panel() === "link" ? "Add link" : "Add player" }}</button>
        <button type="button" class="secondary" (click)="panel.set(null)">Cancel</button>
      </div>
    }
    @if (box()) {
      <div class="row">
        @if (photo(); as node) {
          <label class="field">Describe this photo for people who cannot see it
            <input #alt maxlength="250" dir="auto" [value]="node.attrs?.alt ?? ''" (input)="describe(alt.value)" />
          </label>
        }
        <button type="button" class="secondary" (click)="removeBox()">Remove this part</button>
      </div>
    }
    @if (problem()) { <p role="alert" class="error">{{ problem() }}</p> }
    <div #text class="text" contenteditable="true" role="textbox" aria-multiline="true" [attr.aria-label]="label()"
      (input)="read()" (paste)="paste($event)" (drop)="$event.preventDefault()" (focusin)="selectBox($event)" (click)="selectBox($event)"></div>
  `,
})
export class RichTextEditor {
  private readonly api = inject(Api);
  readonly doc = input.required<RichTextDoc>();
  readonly label = input.required<string>();
  readonly changed = output<RichTextDoc>();
  protected readonly tools = TOOLS;
  protected readonly panels = PANELS;
  protected readonly panel = signal<Panel | null>(null);
  protected readonly problem = signal("");
  /** The box of the part the person chose in the text. */
  protected readonly box = signal<Element | null>(null);
  protected readonly photo = computed(() => {
    const box = this.box();
    const node = box && partOf(box);
    return node?.type === "image" ? node : null;
  });
  private readonly area = viewChild.required<ElementRef<HTMLElement>>("text");
  private readonly address = viewChild<ElementRef<HTMLElement>>("address");
  /** The doc on the screen: writing it again would move the person's cursor. */
  private shown: RichTextDoc | null = null;
  /** Where the cursor was when a panel opened: its fields take the selection away from the text. */
  private place: Range | null = null;

  constructor() {
    effect(() => this.address()?.nativeElement.focus());
    effect(() => {
      const doc = this.doc();
      if (doc === this.shown) return;
      this.shown = doc;
      this.box.set(null);
      this.area().nativeElement.replaceChildren(...docToNodes(doc, document));
      this.endWithLine();
      showPictures(this.api, this.area().nativeElement);
    });
  }

  protected use({ command, value }: Tool): void {
    // The browser keeps a quote around its lines when their format changes, so "Text" takes it off first.
    if (value === "p" && this.isInside("blockquote")) this.run("outdent");
    this.run(command, value);
  }

  protected openPanel(panel: Panel): void {
    this.place = this.selected();
    const noWords = panel === "link" && (!this.place || this.place.collapsed);
    this.problem.set(noWords ? "Select the words for the link first." : "");
    this.panel.set(noWords ? null : panel);
  }

  /** The selection, or the cursor, when it is in the text. */
  private selected(): Range | null {
    const selection = getSelection();
    const range = selection?.rangeCount ? selection.getRangeAt(0) : null;
    const inText = range && this.area().nativeElement.contains(range.commonAncestorContainer);
    return inText ? range.cloneRange() : null;
  }

  /** The typed address becomes a link on the selected words, or a player in the text. */
  protected add(raw: string): void {
    if (this.panel() === "link") this.addLink(raw);
    else this.addPlayer(raw);
  }

  private addLink(raw: string): void {
    const href = linkAddress(raw);
    if (!href) {
      this.problem.set("Write a full address like https://example.com, or a page like /about.");
      return;
    }
    this.backToText();
    this.run("createLink", href);
  }

  private addPlayer(raw: string): void {
    const attrs = embedFromLink(raw);
    if (!attrs) {
      this.problem.set(`Paste the address of one video, track or list. These services work: ${EMBED_NAMES}`);
      return;
    }
    this.insertBoxes([partBox({ type: "embed", attrs }, document)]);
  }

  protected addPhotos(photos: Media[]): void {
    this.insertBoxes(
      photos.map((p) => partBox({ type: "image", attrs: { mediaId: p.id } }, document, thumbnailUrl(p))),
    );
  }

  protected selectBox(event: Event): void {
    this.box.set((event.target as Element).closest("[data-part]"));
    // A click while a panel is open chooses a new place for what the panel adds.
    if (this.panel()) this.place = this.selected();
  }

  protected describe(alt: string): void {
    const box = this.box();
    if (!box) return;
    describePhoto(box, alt.trim());
    this.read();
  }

  protected removeBox(): void {
    this.box()?.remove();
    this.box.set(null);
    this.read();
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
    const nodes = docToNodes(doc, document);
    const [first] = nodes;
    // One paragraph is pasted into the line the cursor is in.
    const inline = nodes.length === 1 && first?.nodeName === "P";
    this.insert(inline ? [...first.childNodes] : nodes);
  }

  protected read(): void {
    this.shown = nodesToDoc(this.area().nativeElement.childNodes);
    this.changed.emit(this.shown);
  }

  /**
   * Puts the boxes below the block the cursor was in, never inside it: a list or code cannot hold them.
   * An empty line there is replaced.
   */
  private insertBoxes(boxes: readonly Node[]): void {
    const area = this.area().nativeElement;
    const at = this.place?.startContainer ?? null;
    const block = [...area.childNodes].find((node) => node.contains(at)) ?? area.lastChild;
    if (!block) area.append(...boxes);
    else if (block.nodeName === "P" && !block.textContent) (block as Element).replaceWith(...boxes);
    else (block as ChildNode).after(...boxes);
    this.endWithLine();
    this.place = document.createRange();
    const below = boxes.at(-1)?.nextSibling;
    if (below) this.place.setStart(below, 0);
    this.backToText();
    this.read();
  }

  /** A box at the end gets an empty line below it, else nobody could write on. It is not saved. */
  private endWithLine(): void {
    const area = this.area().nativeElement;
    if (!area.lastElementChild?.matches("[data-part]")) return;
    const line = document.createElement("p");
    line.append(document.createElement("br"));
    area.append(line);
  }

  private insert(nodes: readonly Node[]): void {
    if (nodes.length === 0) return;
    const holder = document.createElement("div");
    holder.append(...nodes);
    this.run("insertHTML", holder.innerHTML);
    showPictures(this.api, this.area().nativeElement);
  }

  /** Closes the panel and puts the cursor at `place`. */
  private backToText(): void {
    this.panel.set(null);
    this.problem.set("");
    this.area().nativeElement.focus();
    const selection = getSelection();
    selection?.removeAllRanges();
    if (this.place) selection?.addRange(this.place);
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
