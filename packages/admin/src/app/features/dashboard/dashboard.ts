import { ChangeDetectionStrategy, Component, computed, effect, inject, untracked } from "@angular/core";
import { RouterLink } from "@angular/router";
import type { PostCounts } from "@pagewell/schemas";
import { Auth } from "../../core/auth";
import { mayManageSettings } from "../../core/roles";
import { SampleStore } from "../../sample/sample.store";
import { SampleCard } from "../../sample/sample-card";
import { entryTitle } from "../../shared/content";
import { shortDate } from "../../shared/short-date";
import { Card } from "../../shared/ui/card";
import { EmptyState } from "../../shared/ui/empty-state";
import { Icon, type IconName, iconOr } from "../../shared/ui/icon";
import { PageHeader } from "../../shared/ui/page-header";
import { Tile, type Tint } from "../../shared/ui/tile";
import { ApprovalsStore } from "../approvals/approvals.store";
import { DashActivity } from "./dash-activity";
import { DashboardStore } from "./dashboard.store";
import { TemporaryCard } from "./temporary-card";

interface Part {
  name: string;
  what: string;
  icon: IconName;
  tint: Tint;
  link: string;
  go: string;
  summary: string;
}

const total = (c: PostCounts) => c.published + c.draft + c.scheduled + c.in_review;
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

@Component({
  selector: "pw-dashboard",
  imports: [Card, DashActivity, EmptyState, Icon, PageHeader, RouterLink, SampleCard, TemporaryCard, Tile],
  host: { class: "pw-kit block" },
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: "./dashboard.html",
})
export class Dashboard {
  protected readonly store = inject(DashboardStore);
  protected readonly title = entryTitle;
  protected readonly when = shortDate;
  protected readonly plural = plural;
  protected readonly icon = (name: string) => iconOr(name, "list");

  protected readonly approvals = inject(ApprovalsStore);
  private readonly sample = inject(SampleStore);
  private readonly auth = inject(Auth);
  private readonly role = computed(() => this.auth.user()?.role);

  constructor() {
    // Now, and again when the sample site starts, changes or stops: the counts and drafts change.
    effect(() => {
      this.sample.current();
      untracked(() => this.load());
    });
  }

  private load(): void {
    void this.store.load(mayManageSettings(this.role()));
    void this.approvals.load();
  }

  /** The four connected parts with real counts; a count that did not load is left out of the line. */
  protected readonly parts = computed<Part[]>(() => {
    const posts = this.store.counts();
    const pages = this.store.pageCounts();
    const join = (...bits: (string | null)[]) => bits.filter(Boolean).join(" · ");
    const cats = this.store.categories();
    return [
      {
        name: "Content",
        what: "what you write",
        icon: "file",
        tint: "blue",
        link: "/posts",
        go: "Open content",
        summary: join(
          posts && plural(total(posts), "post"),
          cats !== null ? plural(cats, "category", "categories") : null,
        ),
      },
      {
        name: "Your website",
        what: "pages, menu and look",
        icon: "pen",
        tint: "green",
        link: "/edit",
        go: "Edit my website",
        summary: pages ? plural(total(pages), "page") : "",
      },
    ];
  });

  protected readonly draftCount = computed(() => this.store.counts()?.draft ?? 0);

  protected readonly lastDraft = computed(() => this.store.drafts()?.[0] ?? null);
}
