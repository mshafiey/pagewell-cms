import { Dialog, DialogRef } from "@angular/cdk/dialog";
import { Overlay } from "@angular/cdk/overlay";
import type { ComponentType } from "@angular/cdk/portal";
import { ChangeDetectionStrategy, Component, Injectable, InjectionToken, inject, input } from "@angular/core";
import { uid } from "./focus";
import { IconButton } from "./icon-button";

const TITLE_ID = new InjectionToken<string>("pw-dialog-title-id");
const SHEET = new InjectionToken<boolean>("pw-dialog-sheet");
/** Below Tailwind's `sm` a dialog opens as a bottom sheet. */
const PHONE_QUERY = "(max-width: 639.98px)";

export interface DialogOptions {
  /** Force a bottom sheet (true) or a centred dialog (false). Default: sheet on a phone, chosen once at open (a rotate keeps the shape). */
  sheet?: boolean;
}

/**
 * Opens dialogs through the CDK (focus trap, Escape, `aria-modal`, focus restore).
 * The opened component should render `<pw-dialog title="…">` as its root.
 */
@Injectable({ providedIn: "root" })
export class UiDialog {
  private readonly cdk = inject(Dialog);
  private readonly overlay = inject(Overlay);

  open<R, D = unknown, C = unknown>(
    component: ComponentType<C>,
    data?: D,
    options: DialogOptions = {},
  ): DialogRef<R, C> {
    const titleId = uid("dialog-title");
    const sheet = options.sheet ?? globalThis.matchMedia?.(PHONE_QUERY).matches ?? false;
    return this.cdk.open<R, D, C>(component, {
      data,
      ariaLabelledBy: titleId,
      backdropClass: "pw-backdrop",
      panelClass: "pw-dialog-panel",
      providers: [
        { provide: TITLE_ID, useValue: titleId },
        { provide: SHEET, useValue: sheet },
      ],
      ...(sheet && {
        width: "100%",
        maxWidth: "100%",
        positionStrategy: this.overlay.position().global().bottom("0"),
      }),
    });
  }
}

const FRAME = "flex flex-col bg-surface text-fg shadow-lg";
const FRAME_SHAPE = {
  sheet: `${FRAME} max-h-[85dvh] w-full rounded-t-xl pb-[env(safe-area-inset-bottom)]`,
  dialog: `${FRAME} max-h-[85vh] w-[min(32rem,calc(100vw-2rem))] rounded-xl`,
};

/** Dialog frame (a bottom sheet with a grab handle on a phone): title, close button, body, optional `[footer]` slot. */
@Component({
  selector: "pw-dialog",
  imports: [IconButton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { "[class]": "sheet ? shape.sheet : shape.dialog", "[attr.data-sheet]": "sheet || null" },
  template: `
    @if (sheet) {
      <div class="mx-auto mt-2 h-1.25 w-10 shrink-0 rounded-full bg-border-strong" aria-hidden="true"></div>
    }
    <header class="flex items-center justify-between gap-4 px-4 pt-3 sm:px-6 sm:pt-5">
      <h2 [id]="titleId" class="text-lg font-semibold">{{ title() }}</h2>
      <button pwIconButton label="Close" size="sm" class="-me-2" (click)="ref.close()">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
          <path d="M6 6l12 12M18 6L6 18" />
        </svg>
      </button>
    </header>
    <div class="overflow-y-auto px-4 py-4 text-sm sm:px-6"><ng-content /></div>
    <footer class="flex flex-wrap justify-end gap-2 border-t border-border px-4 py-4 empty:hidden sm:px-6 [&>*]:max-sm:flex-1">
      <ng-content select="[footer]" />
    </footer>
  `,
})
export class DialogFrame {
  readonly title = input.required<string>();
  protected readonly ref = inject(DialogRef);
  protected readonly titleId = inject(TITLE_ID, { optional: true }) ?? uid("dialog-title");
  protected readonly sheet = inject(SHEET, { optional: true }) ?? false;
  protected readonly shape = FRAME_SHAPE;
}
