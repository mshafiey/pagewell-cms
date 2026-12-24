import { ChangeDetectionStrategy, Component, inject, signal } from "@angular/core";
import type { PresetId } from "@pagewell/schemas";
import { Button } from "../shared/ui/button";
import { ConfirmService } from "../shared/ui/confirm-dialog";
import { SampleStore } from "./sample.store";
import { SampleTemplates } from "./sample-templates";

const GONE =
  "All content on the site is deleted: the sample posts, pages, menus and photos, and what you or your AI changed in them. Your users and settings stay.";

/** On every screen while the sample site is on (owner only): switch the template or turn it off. Both delete, so both ask. */
@Component({
  selector: "pw-sample-banner",
  host: { class: "pw-kit block" },
  imports: [Button, SampleTemplates],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (store.active()) {
      <section class="mb-4 rounded-xl border border-border bg-tint-amber p-3 text-tint-amber-fg sm:p-4"
        aria-labelledby="sandbox-on" data-testid="sandbox-banner">
        <div class="flex flex-wrap items-center gap-3">
          <p id="sandbox-on" class="min-w-0 flex-1 font-semibold">
            Sandbox: sample content @if (store.current(); as t) { <span>({{ t.label }})</span> }
          </p>
          <button pwButton type="button" variant="secondary" size="sm" [disabled]="store.busy()" (click)="picking.set(!picking())"
            [attr.aria-expanded]="picking()">Switch template</button>
          <button pwButton type="button" variant="danger" size="sm" [disabled]="store.busy() && !stopping()" [busy]="stopping()" (click)="stop()">Turn off</button>
        </div>
        @if (picking()) {
          <pw-sample-templates class="mt-3 block" label="Switch to" (pick)="switchTo($event)" />
        }
        @if (store.busy()) { <p class="mt-2 text-sm" role="status">Working…</p> }
        @if (store.error(); as e) { <p class="mt-2 text-sm text-danger" role="alert">{{ e }}</p> }
      </section>
    }
  `,
})
export class SampleBanner {
  protected readonly store = inject(SampleStore);
  private readonly confirm = inject(ConfirmService);
  protected readonly picking = signal(false);
  protected readonly stopping = signal(false);

  protected async switchTo(preset: PresetId): Promise<void> {
    const ok = await this.confirm.ask({
      ...{ title: "Switch the template?", message: GONE, confirmLabel: "Switch", danger: true },
    });
    if (ok && (await this.store.switchTo(preset))) this.picking.set(false);
  }

  protected async stop(): Promise<void> {
    const ok = await this.confirm.ask({
      ...{ title: "Turn off the sandbox?", message: GONE, confirmLabel: "Turn off", danger: true },
    });
    if (!ok) return;
    this.stopping.set(true);
    await this.store.stop(); // never throws: the store shows the error
    this.stopping.set(false);
  }
}
