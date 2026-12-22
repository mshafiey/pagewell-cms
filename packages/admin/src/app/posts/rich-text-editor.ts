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
import { readMedia, thumbnailUrl } from "../media/media.api";
import { PhotoPicker } from "../media/photo-picker";
import { linkAddress } from "./link-address";
import { nodesToHtml } from "./nodes-html";
import { nodesToDoc, pastedDoc } from "./rich-text-from-dom";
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
      this.showPictures();
    });
  }

  protected use({ command, value }: Tool): void {
    // The browser keeps a quote around its lines when their format changes, so "Text" takes it off first.
    if (value === "p" && this.isInside("blockquote")) this.run("outdent");
    this.run(command, value);
  }

  protected openPanel(panel: Panel): void {
    const selection = getSelection();
    const range = selection?.rangeCount ? selection.getRangeAt(0) : null;
    const inText = range && this.area().nativeElement.contains(range.commonAncestorContainer);
    this.place = inText ? range.cloneRange() : null;
    const noWords = panel === "link" && (!this.place || this.place.collapsed);
    this.problem.set(noWords ? "Select the words for the link first." : "");
    this.panel.set(noWords ? null : panel);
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
  }

  protected describe(alt: string): void {
    const box = this.box();
    if (!box) return;
    describePhoto(box, alt.trim());
    this.read();
  }

  protected removeBox(): void {
    const box = this.box();
    if (!box) return;
    const range = document.createRange();
    range.selectNode(box);
    this.place = range;
    this.backToText();
    this.box.set(null);
    this.run("delete");
  }

  /** Pasted HTML goes through rich text, so only what a post may hold gets in. */
  protected paste(event: ClipboardEvent): void {
    event.preventDefault();
    const plain = event.clipboardData?.getData("text/plain") ?? "";
    if (this.isInside("pre")) {
      this.run("insertText", plain);
      return;
    }
    const doc = pastedDoc(event.clipboardData?.getData("text/html") ?? "", plain);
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

  /** At the end of the text an empty line follows the boxes, so the person can write on. */
  private insertBoxes(boxes: Node[]): void {
    this.backToText();
    const last = this.area().nativeElement.lastChild;
    const at = getSelection()?.anchorNode ?? null;
    const atEnd = !last || at === this.area().nativeElement || last.contains(at);
    const line = document.createElement("p");
    line.append(document.createElement("br"));
    this.insert(atEnd ? [...boxes, line] : boxes);
  }

  private insert(nodes: readonly Node[]): void {
    if (nodes.length === 0) return;
    this.run("insertHTML", nodesToHtml(nodes));
    this.showPictures();
  }

  /** Closes the panel and puts the cursor back where it was, else at the end of the text. */
  private backToText(): void {
    this.panel.set(null);
    this.problem.set("");
    this.area().nativeElement.focus();
    const selection = getSelection();
    selection?.removeAllRanges();
    if (this.place) selection?.addRange(this.place);
    else selection?.selectAllChildren(this.area().nativeElement);
    if (!this.place) selection?.collapseToEnd();
  }

  /** Boxes of photos from the saved text or the clipboard have no picture yet; a deleted photo gets none. */
  private showPictures(): void {
    for (const box of this.area().nativeElement.querySelectorAll("[data-part]:not(:has(img))")) {
      const node = partOf(box);
      if (node?.type !== "image" || !node.attrs?.mediaId) continue;
      readMedia(this.api, node.attrs.mediaId).then(
        (media) => {
          const img = document.createElement("img");
          img.src = thumbnailUrl(media);
          img.alt = "";
          box.prepend(img);
        },
        () => {},
      );
    }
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
