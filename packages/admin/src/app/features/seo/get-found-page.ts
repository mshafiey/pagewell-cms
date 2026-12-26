import { ChangeDetectionStrategy, Component, computed, inject, type OnInit, signal } from "@angular/core";
import { RouterLink } from "@angular/router";
import { firstValueFrom } from "rxjs";
import { ApiClient, apiErrorMessage } from "../../core/api-client";
import { Card } from "../../shared/ui/card";
import { PageHeader } from "../../shared/ui/page-header";
import { SettingsStore } from "../settings/settings.store";
import { buildTips, type SeoFacts } from "./get-found.logic";

interface Health {
  score: number;
  level: keyof typeof LEVELS;
  facts: SeoFacts;
}

const LEVELS = { great: "Great", good: "Good", getting_there: "Getting there" };

const DONE_FOR_YOU = [
  ["Google titles and descriptions", "Made from each page and post"],
  ["A list of all your pages for Google", "Updated each time you publish"],
  ["Nice previews when shared", "Photo and title on WhatsApp, Telegram, X"],
  ["Hidden labels for Google and AI", "Author and date of each post"],
] as const;

/** Get found: score, what is done for you, AI switches and tips (GetFound.dc.html). */
@Component({
  selector: "pw-get-found-page",
  host: { class: "pw-kit block" },
  imports: [RouterLink, Card, PageHeader],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <pw-page-header title="Get found" description="How easy it is for Google and AI tools to find and understand your site." />
    @if (failure(); as err) { <p role="alert" class="mb-3 text-danger">{{ err }}</p> }
    @if (health(); as h) {
      <div class="grid max-w-2xl gap-4">
        <section pwPanel aria-label="Score">
          <p class="text-4xl font-semibold" data-testid="score">{{ h.score }}</p>
          <p class="text-sm text-fg-muted">{{ levels[h.level] }}</p>
        </section>
        <section pwPanel aria-labelledby="gf-auto">
          <h2 id="gf-auto" class="mb-1 font-semibold">Done for you</h2>
          <p class="mb-3 text-sm text-fg-muted">Your site does these by itself. Nothing to set up.</p>
          <ul class="grid gap-2 text-sm">
            @for (d of done; track d[0]) {
              <li>{{ d[0] }}<span class="block text-xs text-fg-muted">{{ d[1] }}</span></li>
            }
          </ul>
        </section>
        <section pwPanel aria-labelledby="gf-ai">
          <h2 id="gf-ai" class="mb-1 font-semibold">AI search</h2>
          <p class="mb-3 text-sm text-fg-muted">People ask ChatGPT, Perplexity and Google AI. Let them read your site so they can show it in answers, with a link.</p>
          <label class="mb-3 flex items-start gap-3 text-sm">
            <input type="checkbox" role="switch" name="ai-search" [checked]="search()" (change)="toggle('search', $any($event.target).checked)" />
            <span>Show my site in AI answers <strong class="text-primary">Recommended</strong></span>
          </label>
          <label class="flex items-start gap-3 text-sm">
            <input type="checkbox" role="switch" name="ai-training" [checked]="training()" (change)="toggle('training', $any($event.target).checked)" />
            <span>Let AI companies learn from my posts<span class="block text-xs text-fg-muted">Used to train their AI. No link back to you.</span></span>
          </label>
        </section>
        <section pwPanel aria-labelledby="gf-tell">
          <h2 id="gf-tell" class="mb-1 font-semibold">Bing and others</h2>
          <p class="mb-3 text-sm text-fg-muted">They hear of each new, changed or removed page, so they look sooner. Only the addresses of public pages are sent. Google does not take part.</p>
          <label class="flex items-start gap-3 text-sm">
            <input type="checkbox" role="switch" name="tell-search" [checked]="tell()" (change)="toggleTell($any($event.target).checked)" />
            <span>Tell them when a page changes</span>
          </label>
        </section>
        <section pwPanel aria-labelledby="gf-tips">
          <h2 id="gf-tips" class="mb-3 font-semibold">Tips · {{ tips().length }} left</h2>
          @for (t of tips(); track t.id) {
            <div class="mb-2 flex items-center justify-between gap-3 rounded-lg bg-surface-muted p-3 text-sm">
              <span>{{ t.title }}<span class="block text-xs text-fg-muted">{{ t.why }}</span></span>
              <a [routerLink]="t.path" class="shrink-0 text-primary underline">{{ t.label }}</a>
            </div>
          } @empty {
            <p class="text-sm text-fg-muted">Nothing to fix.</p>
          }
        </section>
        <section pwPanel aria-labelledby="gf-more">
          <h2 id="gf-more" class="mb-2 font-semibold">More</h2>
          <ul class="grid gap-2 text-sm">
            <li><a routerLink="/settings/connections" class="text-primary underline">Connect Google and Bing</a> <span class="text-fg-muted">Optional</span></li>
            <li><a routerLink="/redirects" class="text-primary underline">Moved pages (redirects)</a></li>
          </ul>
        </section>
      </div>
    }
  `,
})
export class GetFoundPage implements OnInit {
  private readonly api = inject(ApiClient);
  private readonly settings = inject(SettingsStore);
  protected readonly done = DONE_FOR_YOU;
  protected readonly levels = LEVELS;
  protected readonly health = signal<Health | null>(null);
  protected readonly failure = signal<string | null>(null);
  protected readonly search = signal(true);
  protected readonly training = signal(false);
  protected readonly tell = signal(false);
  protected readonly tips = computed(() => buildTips(this.health()?.facts));

  async ngOnInit(): Promise<void> {
    try {
      await this.settings.load();
      const site = this.settings.settings();
      const ai = site?.aiAccess;
      this.tell.set(site?.tellSearchEngines ?? false);
      this.search.set(ai?.search ?? true);
      this.training.set(ai?.training ?? false);
    } catch (err) {
      this.failure.set(apiErrorMessage(err, "Could not load this page."));
      return;
    }
    await this.refresh();
  }

  protected async toggle(key: "search" | "training", on: boolean): Promise<void> {
    const before = { search: this.search(), training: this.training() };
    this[key].set(on);
    this.failure.set(null);
    try {
      await this.settings.save({ aiAccess: { ...before, [key]: on } });
    } catch (err) {
      this[key].set(before[key]);
      return this.failure.set(apiErrorMessage(err, "Could not save."));
    }
    await this.refresh();
  }

  protected async toggleTell(on: boolean): Promise<void> {
    this.tell.set(on);
    this.failure.set(null);
    try {
      await this.settings.save({ tellSearchEngines: on });
    } catch (err) {
      this.tell.set(!on);
      this.failure.set(apiErrorMessage(err, "Could not save."));
    }
  }

  private async refresh(): Promise<void> {
    try {
      this.health.set(await firstValueFrom(this.api.get<Health>("seo/health")));
    } catch (err) {
      this.failure.set(apiErrorMessage(err, "Could not load this page."));
    }
  }
}
