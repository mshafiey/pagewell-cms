import { signal } from "@angular/core";
import { type Box, PHONE_MAX, placeCard, placeTag } from "./place.logic";

type Point = { left: number; top: number };
const samePoint = (a: Point | null, b: Point | null) => a?.left === b?.left && a?.top === b?.top;

export interface Screen {
  stage: HTMLElement;
  card: HTMLElement | undefined;
  tag: HTMLElement | undefined;
  /** The chosen part reads right to left: its name tag goes at its right. */
  rtl: boolean;
  /** How wide the page is drawn. */
  pageWidth: number;
  isPhone: boolean;
}

/** Where the panel and the name tag of the chosen part are on the screen. On a phone the panel is a sheet. */
export class Places {
  private readonly cardSize = new ResizeObserver(() => this.grown());
  private grown: () => void = () => undefined;

  /** The panel grows when its tabs and photo arrive: then `grown` places it again. */
  watch(card: HTMLElement | undefined, grown: () => void): void {
    this.grown = grown;
    this.cardSize.disconnect();
    if (card) this.cardSize.observe(card);
  }

  stop(): void {
    this.cardSize.disconnect();
  }

  readonly cardAt = signal<Point | null>(null, { equal: samePoint });
  readonly tagAt = signal<Point | null>(null, { equal: samePoint });

  place(part: Box | null, { stage, card, tag, rtl, pageWidth, isPhone }: Screen): void {
    const at = stage.getBoundingClientRect();
    const view = { width: innerWidth, height: innerHeight };
    if (tag) this.tagAt.set(placeTag(part, tag.offsetWidth, view, at.top, rtl));
    if (!card) return;
    if (view.width < PHONE_MAX) {
      this.cardAt.set(null);
      return;
    }
    const size = { width: card.offsetWidth, height: card.offsetHeight };
    const phoneRight = isPhone ? (at.left + at.right + pageWidth) / 2 + 9 : null;
    this.cardAt.set(placeCard(part, phoneRight, size, view, at.top));
  }
}
