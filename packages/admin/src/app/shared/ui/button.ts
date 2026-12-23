import { ChangeDetectionStrategy, Component, computed, ElementRef, inject, input } from "@angular/core";
import { FOCUS_RING } from "./focus";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger" | "ai";
export type ButtonSize = "sm" | "md";

// `pw-press` (styles.css): pointer cursor and the pressed feel. `relative`: the busy spinner sits on top.
const BASE = `pw-press relative inline-flex items-center justify-center gap-2 rounded-md font-semibold transition disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50 ${FOCUS_RING}`;

export const BUTTON_VARIANTS: Record<ButtonVariant, string> = {
  primary: "bg-primary text-primary-fg hover:bg-primary-hover",
  // "Outline" (22.8, chosen by the user): a line and a small edge below, so it reads as a button, not a label.
  secondary:
    "border border-border-strong bg-surface text-fg shadow-[0_1px_0_var(--pw-border-strong)] hover:border-fg/35 hover:bg-hover active:bg-muted active:shadow-none",
  ghost: "text-fg hover:bg-hover active:bg-muted",
  danger: "bg-danger text-danger-fg shadow-sm hover:bg-danger-hover",
  /** AI things only (Note for my AI), phase 16. */
  ai: "bg-ai text-primary-fg hover:opacity-90",
};

const SIZES: Record<ButtonSize, string> = {
  sm: "h-9 px-3 text-sm",
  md: "h-11 px-4 text-sm",
};

/** While busy the label keeps its place (the width does not jump) but is not seen; the spinner is. */
const BUSY = "text-transparent [&>:not([data-spinner])]:invisible";
const SPINNER: Record<ButtonVariant, string> = {
  primary: "text-primary-fg",
  secondary: "text-fg",
  ghost: "text-fg",
  danger: "text-danger-fg",
  ai: "text-primary-fg",
};

/**
 * Native button or link with our look: `<button pwButton variant="secondary">`.
 * `[busy]="saving()"` while the button's own API call runs (22.8): a spinner, no second click, `aria-busy`.
 * The button stays focusable (not `disabled`), so the keyboard focus is not lost.
 */
@Component({
  selector: "button[pwButton], a[pwButton]",
  template: `<ng-content />@if (busy()) {<span data-spinner aria-hidden="true" class="absolute inset-0 grid place-items-center" [class]="spinner()"><span class="size-4 animate-spin rounded-full border-2 border-current border-t-transparent motion-reduce:animate-none"></span></span>}`,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { "[class]": "classes()", "[attr.aria-busy]": "busy() ? 'true' : null" },
})
export class Button {
  readonly variant = input<ButtonVariant>("primary");
  readonly size = input<ButtonSize>("md");
  readonly busy = input(false);
  protected readonly spinner = computed(() => SPINNER[this.variant()]);
  protected readonly classes = computed(
    () => `${BASE} ${BUTTON_VARIANTS[this.variant()]} ${SIZES[this.size()]}${this.busy() ? ` ${BUSY}` : ""}`,
  );

  constructor() {
    // Registered before any `(click)` of the template, and in the capture phase: a busy button swallows the click.
    inject<ElementRef<HTMLElement>>(ElementRef).nativeElement.addEventListener(
      "click",
      (event) => {
        if (!this.busy()) return;
        event.preventDefault();
        event.stopImmediatePropagation();
      },
      true,
    );
  }
}
