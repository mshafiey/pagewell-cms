import { ChangeDetectionStrategy, Component, inject, input, signal } from "@angular/core";
import type { Locale, WaitingPagePreview } from "@pagewell/schemas";
import { Api, errorMessage } from "../../core/api";
import { localeName } from "../../core/locale-name";
import { Button } from "../../shared/ui/button";
import { Control } from "../../shared/ui/form-field";
import { PreviewFrame } from "../../website/preview-frame";

/** A waiting page as visitors will see it, in the same frame without scripts as the website preview (ADR 0069). */
@Component({
  selector: "pw-page-preview",
  imports: [Button, Control, PreviewFrame],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (preview(); as shown) {
      @if (shown.locales.length > 1) {
        <label class="mb-2 block text-sm font-medium">Language of the preview
          <select pwSelect [disabled]="busy()" (change)="load($any($event.target).value)">
            @for (l of shown.locales; track l) { <option [value]="l" [selected]="l === shown.locale">{{ name(l) }}</option> }
          </select>
        </label>
      }
      <pw-preview-frame [html]="shown.html" />
    } @else {
      <button pwButton variant="secondary" type="button" [disabled]="busy()" (click)="load()">See the page</button>
    }
    @if (error()) { <p role="alert" class="text-sm text-danger">{{ error() }}</p> }
  `,
})
export class PagePreview {
  private readonly api = inject(Api);
  readonly id = input.required<string>();
  /** The version "Approve" makes live: no other one is shown. */
  readonly version = input.required<string>();
  protected readonly preview = signal<WaitingPagePreview | null>(null);
  protected readonly busy = signal(false);
  protected readonly error = signal("");
  protected readonly name = (locale: string) => localeName(locale);

  protected async load(locale?: Locale): Promise<void> {
    this.busy.set(true);
    this.error.set("");
    try {
      const drawn = await this.api.get<WaitingPagePreview>(
        `approvals/page/${encodeURIComponent(this.id())}/preview${locale ? `?locale=${locale}` : ""}`,
      );
      const same = drawn.updatedAt === this.version();
      this.preview.set(same ? drawn : null);
      if (!same) this.error.set("The page was changed meanwhile. Reload this screen to see the new version.");
    } catch (err) {
      this.preview.set(null);
      this.error.set(errorMessage(err, "Could not draw this page."));
    } finally {
      this.busy.set(false);
    }
  }
}
