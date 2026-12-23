import { ChangeDetectionStrategy, Component, input, output } from "@angular/core";
import { FormsModule } from "@angular/forms";
import type { PostTranslation } from "@pagewell/schemas";
import { Control, FormField } from "../../shared/ui/form-field";
import { GooglePreview } from "./google-preview";

export type SeoKey = "slug" | "summary" | "seoTitle" | "seoDescription";
export interface SeoEdit {
  key: SeoKey;
  value: string;
}

/** Side panel, per language: web address, summary, search title/description and the Google preview. */
@Component({
  selector: "pw-post-seo",
  imports: [FormsModule, Control, FormField, GooglePreview],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: "block space-y-4" },
  template: `
    <pw-form-field label="Web address" hint="Letters, numbers and dashes.">
      <input pwInput dir="ltr" [ngModel]="t().slug" (ngModelChange)="edit('slug', $event)" />
    </pw-form-field>
    <pw-form-field label="Summary" hint="Shown in lists and shared links.">
      <textarea pwTextarea dir="auto" rows="3" [ngModel]="t().summary" (ngModelChange)="edit('summary', $event)"></textarea>
    </pw-form-field>
    <section aria-labelledby="ps-google" class="space-y-3">
      <h3 id="ps-google" class="text-sm font-semibold">Google preview</h3>
      <pw-google-preview [source]="t()" [siteUrl]="siteUrl()" />
      <pw-form-field label="Search title" [hint]="count(t().seoTitle, 70, 'title')">
        <input pwInput dir="auto" maxlength="70" [ngModel]="t().seoTitle" (ngModelChange)="edit('seoTitle', $event)" />
      </pw-form-field>
      <pw-form-field label="Search description" [hint]="count(t().seoDescription, 160, 'summary')">
        <textarea pwTextarea dir="auto" rows="3" maxlength="160" [ngModel]="t().seoDescription" (ngModelChange)="edit('seoDescription', $event)"></textarea>
      </pw-form-field>
    </section>
  `,
})
export class PostSeo {
  readonly t = input.required<PostTranslation>();
  readonly siteUrl = input<string | null>(null);
  readonly changed = output<SeoEdit>();

  protected edit(key: SeoKey, value: string): void {
    this.changed.emit({ key, value });
  }

  protected count(text: string | undefined, max: number, fallback: string): string {
    return `${text?.length ?? 0} / ${max} · empty uses the ${fallback}`;
  }
}
