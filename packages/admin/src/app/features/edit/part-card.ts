import { Component, type ElementRef, input, output, viewChild } from "@angular/core";
import { RouterLink } from "@angular/router";
import { Button } from "../../shared/ui/button";
import { FOCUS_RING } from "../../shared/ui/focus";
import { Icon } from "../../shared/ui/icon";
import { IconButton } from "../../shared/ui/icon-button";
import type { PartInfo, Reach } from "./parts.logic";

const REACH: Record<Reach, { box: string; text: string }> = {
  site: { box: "bg-every-soft", text: "text-every" },
  page: { box: "bg-primary-soft", text: "text-primary-soft-fg" },
  content: { box: "bg-content-soft", text: "text-content" },
};

/** The panel of the chosen part (31.10): what it is, the parts around it, where it comes from. */
@Component({
  selector: "pw-part-card",
  imports: [Button, Icon, IconButton, RouterLink],
  host: { class: "flex min-h-0 flex-col overflow-y-auto pb-4" },
  template: `
    <div class="flex items-start gap-2 px-4 pt-3">
      <h2 #title tabindex="-1" class="flex-1 self-center text-lg font-semibold outline-none">{{ part().name }}</h2>
      <button pwIconButton label="Close" type="button" (click)="closed.emit()"><pw-icon name="close" /></button>
    </div>
    @if (around().length > 0) {
      <nav aria-label="Around this part" class="hidden flex-wrap items-center px-4 text-[13px] text-fg-muted min-[700px]:flex">
        @for (up of around(); track up.address) {
          <button type="button" class="pw-press rounded-sm py-1.5 underline underline-offset-3 {{ ring }}" (click)="choose.emit(up.address)">{{ up.name }}</button>
          <span aria-hidden="true" class="px-1.5">›</span>
        }
        <span aria-current="true">{{ part().name }}</span>
      </nav>
    }
    <div class="mx-4 mt-1.5 flex items-center gap-3 rounded-xl px-3 py-2 text-sm {{ reach[part().reach].box }}">
      <p class="min-w-0 flex-1">
        <b class="block {{ reach[part().reach].text }}"><bdi>{{ part().where }}</bdi></b>
        <bdi>{{ part().hint }}</bdi>
      </p>
      @if (part().open; as open) {
        <a pwButton size="sm" variant="secondary" [routerLink]="open.link" [queryParams]="open.query">{{ open.label }}</a>
      }
    </div>
    <div class="px-4 pt-3"><ng-content /></div>
    @if (around().length > 0) {
      <!-- 31.24 N4: every part around it is one tap away, the nearest first (an entry, then its section). -->
      <div class="flex flex-wrap gap-2 px-4 pt-3 min-[700px]:hidden">
        @for (up of around().slice().reverse(); track up.address) {
          <button pwButton size="sm" variant="secondary" type="button" (click)="choose.emit(up.address)"><pw-icon name="up" class="size-4" />{{ up.name }}</button>
        }
      </div>
    }
  `,
})
export class PartCard {
  readonly part = input.required<PartInfo>();
  readonly around = input.required<{ address: string; name: string }[]>();
  readonly choose = output<string>();
  readonly closed = output<void>();
  private readonly title = viewChild.required<ElementRef<HTMLElement>>("title");
  protected readonly reach = REACH;
  protected readonly ring = FOCUS_RING;

  focus(): void {
    this.title().nativeElement.focus({ preventScroll: true });
  }
}
