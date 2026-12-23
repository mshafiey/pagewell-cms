import { ChangeDetectionStrategy, Component, Injectable, inject, signal } from "@angular/core";
import { IconButton } from "./icon-button";

export type ToastTone = "info" | "success" | "danger";
export interface Toast {
  id: number;
  message: string;
  tone: ToastTone;
}

/** Short messages in a corner: `inject(ToastService).show("Saved", "success")`. */
@Injectable({ providedIn: "root" })
export class ToastService {
  private next = 1;
  readonly toasts = signal<Toast[]>([]);

  show(message: string, tone: ToastTone = "info", timeoutMs = 5000): void {
    const id = this.next++;
    this.toasts.update((list) => [...list.slice(-2), { id, message, tone }]);
    if (timeoutMs > 0) setTimeout(() => this.dismiss(id), timeoutMs);
  }

  dismiss(id: number): void {
    this.toasts.update((list) => list.filter((t) => t.id !== id));
  }
}

const TONES: Record<ToastTone, { tile: string }> = {
  info: { tile: "bg-info-soft" },
  success: { tile: "bg-success-soft" },
  danger: { tile: "bg-danger-soft" },
};

/**
 * Place once (in the app root). The box is a polite live region, so screen readers read new toasts.
 * Phone: full width above the bottom tab bar. Computer (lg, no tab bar): bottom end corner.
 */
@Component({
  selector: "pw-toaster",
  imports: [IconButton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div role="status" class="pointer-events-none fixed inset-x-4 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-[1100] flex flex-col gap-2 lg:inset-x-auto lg:end-4 lg:bottom-4 lg:w-90">
      @for (t of toasts.toasts(); track t.id) {
        <div class="pointer-events-auto flex items-center gap-3 rounded-xl border border-border {{ tones[t.tone].tile }} p-2.5 text-sm text-fg shadow-lg">
          <p class="flex-1">{{ t.message }}</p>
          <button pwIconButton label="Dismiss" size="sm" (click)="toasts.dismiss(t.id)">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>
      }
    </div>
  `,
})
export class Toaster {
  protected readonly toasts = inject(ToastService);
  protected readonly tones = TONES;
}
