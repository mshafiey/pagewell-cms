import {
  Component,
  computed,
  type ElementRef,
  effect,
  inject,
  input,
  type OnDestroy,
  output,
  signal,
  untracked,
  viewChild,
} from "@angular/core";
import { DomSanitizer, type SafeHtml } from "@angular/platform-browser";
import { elementAt, noteEmpty, onScreen, partAt, partsAround, startTyping, twins } from "./frame-parts";
import { FRAME_STYLE, PART_COLOURS } from "./frame-style";
import type { Reach } from "./parts.logic";
import type { Box } from "./place.logic";

/** A chosen part: its address, and which of the places that show it was clicked (the site name is on a page twice). */
export interface Pick {
  address: string;
  nth: number;
}
/** Where the chosen part is on the screen, and the addresses of the parts around it, outermost first. */
export interface Placed {
  part: Box;
  around: string[];
  /** The part reads right to left (a Persian page). */
  rtl: boolean;
}

/**
 * The page of the editor (31.10): the test preview in a sandboxed frame without scripts (ADR 0073). Clicks and keys
 * are handled from the admin side (the frame is same-origin). The frame is as tall as its page, so the stage around
 * it scrolls. A computer page on a small screen is made smaller as a whole.
 */
@Component({
  selector: "pw-edit-canvas",
  host: { class: "mx-auto block overflow-hidden bg-white shadow-lg", "[style]": "outer()" },
  template: `
    <iframe #frame sandbox="allow-same-origin" [srcdoc]="first()" title="Your website" (load)="attach()"
      class="block origin-top-left border-0 bg-white" [style.width.px]="width()" [style.height.px]="height()"
      [style.transform]="'scale(' + scale() + ')'"></iframe>
  `,
})
export class EditCanvas implements OnDestroy {
  /** Must come from the preview API (our renderer, every value escaped). */
  readonly html = input.required<string>();
  /** The width of the page itself, and how much smaller it is shown. */
  readonly width = input.required<number>();
  readonly scale = input.required<number>();
  /** Off = look only: the page as visitors see it, links lead to their page. */
  readonly editing = input.required<boolean>();
  readonly chosen = input.required<Pick | null>();
  readonly reachOf = input.required<(address: string) => Reach | undefined>();
  /** What an invisible section is called, e.g. "Photos: nothing to show yet". */
  readonly emptyNote = input.required<(address: string) => string>();
  /** The words a part shows when they can be typed on the page, else null. */
  readonly wordsOf = input.required<(address: string) => string | null>();
  readonly choose = output<Pick | null>();
  /** Words typed on the page; `typing` false when the person stopped (left the words). */
  readonly typed = output<string>();
  readonly typing = output<boolean>();
  readonly follow = output<string>();
  /** "+ Add section" after the section with this id ("" = the top). */
  readonly add = output<string>();
  /** Keys pressed inside the frame do not reach the admin page. */
  readonly key = output<KeyboardEvent>();
  readonly placed = output<Placed | null>();

  private readonly frame = viewChild.required<ElementRef<HTMLIFrameElement>>("frame");
  private readonly sanitizer = inject(DomSanitizer);
  protected readonly first = signal<SafeHtml | null>(null);
  protected readonly height = signal(760);
  protected readonly outer = computed(
    () => `width:${this.width() * this.scale()}px;height:${this.height() * this.scale()}px`,
  );
  private doc: Document | null = null;
  private hovered: Element | null = null;
  private readonly resize = new ResizeObserver(() => this.measure());

  constructor() {
    effect(() => {
      const html = this.html();
      untracked(() => this.show(html));
    });
    effect(() => {
      this.editing();
      this.chosen();
      untracked(() => this.mark());
    });
    effect(() => {
      this.width();
      // A page is at least as tall as its frame, so a new width starts small.
      this.height.set(400);
    });
  }

  ngOnDestroy(): void {
    this.resize.disconnect();
  }

  protected attach(): void {
    const doc = this.frame().nativeElement.contentDocument;
    // The empty first document of a new frame loads before the inputs are there.
    if (!doc || doc === this.doc || doc.URL === "about:blank") return;
    this.doc = doc;
    doc.addEventListener("click", (e) => this.onClick(e));
    doc.addEventListener("submit", (e) => e.preventDefault());
    doc.addEventListener("keydown", (e) => this.onKey(e));
    doc.addEventListener("pointerover", (e) =>
      this.hover(this.editing() && e.pointerType === "mouse" ? partAt(e) : null),
    );
    doc.addEventListener("pointerout", (e) => {
      if (!e.relatedTarget) this.hover(null);
    });
    this.show(this.html());
  }

  private show(html: string): void {
    if (!this.doc) {
      if (!this.first()) this.first.set(this.sanitizer.bypassSecurityTrustHtml(html));
      return;
    }
    const next = new DOMParser().parseFromString(html, "text/html");
    const style = next.createElement("style");
    style.textContent = FRAME_STYLE;
    next.head.append(style);
    this.doc.replaceChild(this.doc.importNode(next.documentElement, true), this.doc.documentElement);
    this.hovered = null;
    this.resize.disconnect();
    this.resize.observe(this.doc.documentElement);
    this.resize.observe(this.doc.body);
    this.mark();
  }

  /** Puts the mode, the colours and the chosen part on the page. */
  private mark(): void {
    const { doc } = this;
    if (!doc) return;
    const editing = this.editing();
    doc.documentElement.classList.toggle("pw-edit", editing);
    doc.documentElement.classList.toggle("pw-look", !editing);
    for (const el of doc.querySelectorAll<HTMLElement>("[data-r]")) {
      el.classList.remove("pw-sel");
      if (editing) el.tabIndex = 0;
      else el.removeAttribute("tabindex");
      noteEmpty(el, this.emptyNote());
    }
    const chosen = this.findChosen();
    chosen?.style.setProperty("--pw-part", this.colourOf(chosen.dataset.r ?? ""));
    chosen?.classList.add("pw-sel");
    this.measure();
  }

  private find(pick: Pick): HTMLElement | undefined {
    const all = twins(this.doc, pick.address);
    return all[pick.nth] ?? all[0];
  }

  private findChosen(): HTMLElement | undefined {
    const pick = this.chosen();
    return pick && this.editing() ? this.find(pick) : undefined;
  }

  private colourOf(address: string): string {
    return PART_COLOURS[this.reachOf()(address) ?? "page"];
  }

  /** The frame gets as tall as the page; then the place of the chosen part is sent. Also called when the stage scrolls. */
  measure(): void {
    const { doc } = this;
    if (!doc?.body) return;
    this.height.set(Math.ceil(Math.max(doc.documentElement.getBoundingClientRect().height, 200)));
    const el = this.findChosen();
    if (!el) {
      this.placed.emit(null);
      return;
    }
    const part = onScreen(el, this.frame().nativeElement, this.scale());
    const rtl = el.ownerDocument.defaultView?.getComputedStyle(el).direction === "rtl";
    this.placed.emit({ part, around: partsAround(el), rtl });
  }

  /** Back to the chosen part after the panel was closed with the keyboard. */
  focusPart(pick: Pick): void {
    this.find(pick)?.focus({ preventScroll: true });
  }

  private hover(el: HTMLElement | null): void {
    if (el === this.hovered) return;
    this.hovered?.classList.remove("pw-hov");
    this.hovered = el;
    el?.style.setProperty("--pw-part", this.colourOf(el.dataset.r ?? ""));
    el?.classList.add("pw-hov");
  }

  private onClick(e: MouseEvent): void {
    const link = elementAt(e)?.closest<HTMLAnchorElement>("a[href]");
    if (!this.editing()) {
      if (!link) return;
      e.preventDefault();
      this.follow.emit(link.getAttribute("href") ?? "");
      return;
    }
    const add = elementAt(e)?.closest<HTMLElement>("[data-add]");
    if (add) {
      e.preventDefault();
      this.add.emit(add.dataset.add ?? "");
      return;
    }
    // Tabs of a section and closed questions still open, so what is in them can be chosen too.
    const summary = elementAt(e)?.closest("summary");
    if (!elementAt(e)?.closest("label,input")) e.preventDefault();
    if (summary?.parentElement) summary.parentElement.toggleAttribute("open", true);
    // A label sends a second click for its field. A field without a label (newsletter box) chooses its section.
    if (elementAt(e)?.matches("input") && elementAt(e)?.closest("label")) return;
    const el = partAt(e);
    if (el?.isContentEditable) return;
    if (el && el === this.findChosen() && this.type(el)) return;
    this.chooseAt(el);
  }

  /** A second click on the chosen words: type them right there. */
  private type(el: HTMLElement): boolean {
    const words = this.wordsOf()(el.dataset.r ?? "");
    if (words === null) return false;
    const typing = startTyping(
      el,
      words,
      (text) => this.typed.emit(text),
      () => this.typing.emit(false),
    );
    if (typing) this.typing.emit(true);
    return typing;
  }

  private chooseAt(el: HTMLElement | null): void {
    const address = el?.dataset.r;
    const pick = el && address ? { address, nth: Math.max(0, twins(this.doc, address).indexOf(el)) } : null;
    this.choose.emit(pick);
  }

  private onKey(e: KeyboardEvent): void {
    const el = partAt(e);
    // Keys typed into words stay there: a space is a space, not "choose".
    if (el?.isContentEditable) return;
    if (this.editing() && (e.key === "Enter" || e.key === " ") && el && el === elementAt(e)) {
      e.preventDefault();
      this.chooseAt(el);
    }
    this.key.emit(e);
  }
}
