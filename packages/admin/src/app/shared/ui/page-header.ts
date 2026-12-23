import { ChangeDetectionStrategy, Component, input } from "@angular/core";

/**
 * Page title row: `h1` + one-line description, actions at the end (they wrap under the title on a phone).
 * `<pw-page-header title="Posts" description="…"><button pwButton>New post</button></pw-page-header>`
 */
@Component({
  selector: "pw-page-header",
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: "mb-5 flex flex-wrap items-end justify-between gap-x-4 gap-y-3" },
  template: `
    <div class="min-w-0">
      <h1 class="text-xl font-bold tracking-tight text-fg sm:text-2xl">
        {{ title() }}
      </h1>
      @if (description()) {
        <p class="mt-1 text-sm text-fg-muted">{{ description() }}</p>
      }
    </div>
    <div class="flex flex-wrap gap-2 empty:hidden"><ng-content /></div>
  `,
})
export class PageHeader {
  readonly title = input.required<string>();
  readonly description = input<string>();
}
