import { ChangeDetectionStrategy, Component, computed, input } from "@angular/core";
import type { PostTranslation } from "@pagewell/schemas";
import { directionOf } from "../../shared/site-languages";

const TITLE_MAX = 60;
const TEXT_MAX = 160;

export type PreviewSource = Pick<
  PostTranslation,
  "locale" | "title" | "slug" | "summary" | "seoTitle" | "seoDescription"
>;

const cut = (text: string, max: number): string =>
  text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;

/** What a search result would show: SEO fields first, then title and summary. The path matches the site (`/<locale>/<slug>/`). */
export function previewOf(t: PreviewSource, siteUrl: string | null) {
  const host = siteUrl ? new URL(siteUrl).host : "your-site";
  return {
    title: cut(t.seoTitle || t.title || "Untitled", TITLE_MAX),
    path: [host, t.locale, t.slug || "…"].join(" › "),
    text: cut(
      t.seoDescription || t.summary || "Add a short description so people know what this is about.",
      TEXT_MAX,
    ),
  };
}

@Component({
  selector: "pw-google-preview",
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <figure class="rounded-xl border border-border bg-surface p-3" [attr.dir]="dir(source().locale)">
      <figcaption class="sr-only">Google preview</figcaption>
      <p class="truncate text-xs text-fg-muted" dir="ltr">{{ preview().path }}</p>
      <p class="mt-0.5 text-base leading-snug text-primary">{{ preview().title }}</p>
      <p class="mt-1 text-sm text-fg-muted">{{ preview().text }}</p>
    </figure>
  `,
})
export class GooglePreview {
  protected readonly dir = directionOf;
  readonly source = input.required<PreviewSource>();
  readonly siteUrl = input<string | null>(null);
  protected readonly preview = computed(() => previewOf(this.source(), this.siteUrl()));
}
