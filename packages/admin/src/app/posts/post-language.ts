import { ChangeDetectionStrategy, Component, input, output } from "@angular/core";
import { type PostWords, suggestedSlug } from "./post-form";
import { RichTextEditor } from "./rich-text-editor";

type Field = "title" | "slug" | "summary" | "seoTitle" | "seoDescription";

/** The words of a post in one language. The part around it sets that language and its direction. */
@Component({
  selector: "pw-post-language",
  imports: [RichTextEditor],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let w = words();
    <div class="stack">
      <label class="field"><span lang="en">Title</span>
        <input maxlength="200" [value]="w.title" (input)="set('title', $event)" />
      </label>
      <label class="field"><span lang="en">Summary</span>
        <textarea rows="2" maxlength="500" [value]="w.summary ?? ''" (input)="set('summary', $event)"></textarea>
      </label>
      <pw-rich-text-editor label="Text" [doc]="w.body" (changed)="changed.emit({ body: $event })" />
      <label class="field"><span lang="en">Address</span>
        <input [value]="w.slug" [placeholder]="slug(w)" (input)="set('slug', $event)" />
      </label>
      <label class="field"><span lang="en">Title for search engines</span>
        <input maxlength="70" [value]="w.seoTitle ?? ''" (input)="set('seoTitle', $event)" />
      </label>
      <label class="field"><span lang="en">Summary for search engines</span>
        <textarea rows="2" maxlength="160" [value]="w.seoDescription ?? ''" (input)="set('seoDescription', $event)"></textarea>
      </label>
    </div>
  `,
})
export class PostLanguage {
  readonly words = input.required<PostWords>();
  readonly changed = output<Partial<PostWords>>();
  protected readonly slug = suggestedSlug;

  protected set(field: Field, event: Event): void {
    this.changed.emit({ [field]: (event.target as HTMLInputElement | HTMLTextAreaElement).value });
  }
}
