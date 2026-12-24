import { ChangeDetectionStrategy, Component, inject } from "@angular/core";
import { RouterLink } from "@angular/router";
import { Card } from "../shared/ui/card";
import { SampleStore } from "./sample.store";
import { SampleTemplates } from "./sample-templates";

/** On "Your site" while the site has no content yet (owner only): a sample site, or the setup that was skipped. */
@Component({
  selector: "pw-sample-card",
  host: { class: "block empty:hidden" },
  imports: [Card, RouterLink, SampleTemplates],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (store.view()?.canStart) {
      <section pwPanel aria-labelledby="sandbox-try" data-testid="sandbox-card">
        <h2 id="sandbox-try" class="font-semibold">Try a sample site</h2>
        <p class="mt-1 mb-4 text-sm text-fg-muted">
          Fill your empty site with sample posts, pages and photos to see how it looks. Turn it off any time:
          all sample content is deleted and you start your real site.
        </p>
        <pw-sample-templates label="Sample sites" (pick)="store.start($event)" />
        <p class="mt-3 text-sm text-fg-muted">Ready for the real one? <a routerLink="/welcome" class="font-medium text-primary underline">Set up my website</a></p>
        @if (store.busy()) { <p class="mt-3 text-sm text-fg-muted" role="status">Loading the sample site…</p> }
        @if (store.error(); as e) { <p class="mt-3 text-sm text-danger" role="alert">{{ e }}</p> }
      </section>
    }
  `,
})
export class SampleCard {
  protected readonly store = inject(SampleStore);
}
