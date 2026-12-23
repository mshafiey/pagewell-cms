import { ChangeDetectionStrategy, Component, computed, inject, signal } from "@angular/core";
import { RouterLink } from "@angular/router";
import type { AuditEntry } from "@pagewell/schemas";
import { Waiting } from "../approvals/waiting";
import { Api } from "../core/api";
import { Auth } from "../core/auth";
import { mayManageSettings, mayOrganise } from "../core/roles";
import { Site } from "../core/site";
import { listMenus } from "../menus/menus.api";
import { listPages } from "../pages/pages.api";
import { listPosts } from "../posts/posts.api";
import { SampleSite } from "../sample/sample-site";
import { EmptyState } from "../shared/empty-state";
import { Icon, type IconName } from "../shared/icon";
import { Tile, type Tint } from "../shared/tile";
import { listCategories } from "../topics/topics.api";
import { activityWords, readActivity } from "./activity";

type Part = {
  title: string;
  hint: string;
  icon: IconName;
  tint: Tint;
  count: string;
  link: string;
  path: string;
};
type Counts = { posts: string; pages: string; categories: string; menus: string };

const count = (n: number | string, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** The number of entries, or "50+" when the first page of the list is not all of them. */
const sizeOf = (list: { items: unknown[]; nextCursor: string | null }) =>
  list.nextCursor ? `${list.items.length}+` : list.items.length;

/**
 * The first screen after sign-in: the four parts of a website, what waits for this person, and what happened
 * last. The owner of an empty site sets it up here.
 */
@Component({
  selector: "pw-home",
  imports: [RouterLink, EmptyState, Icon, SampleSite, Tile],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: "./home.css",
  template: `
    <div class="head">
      <div>
        <h1>Your site</h1>
        <p class="muted">Four parts work together. You write content, pages show it, the menu links the pages, and one look styles them all.</p>
      </div>
      <a class="button" routerLink="/posts/new"><pw-icon name="plus" />Write a post</a>
    </div>
    @if (role() === "owner") { <pw-sample-site (changed)="site.load(); load()" /> }
    <ol class="parts">
      @for (part of parts(); track part.title) {
        <li class="card">
          <div class="title">
            <pw-tile [icon]="part.icon" [tint]="part.tint" />
            <div><h2><span class="muted">{{ $index + 1 }}.</span> {{ part.title }}</h2><small class="muted">{{ part.hint }}</small></div>
          </div>
          <p class="count">{{ part.count }}</p>
          <a [routerLink]="part.path">{{ part.link }} <span aria-hidden="true">→</span></a>
        </li>
      }
    </ol>
    <div class="columns">
      <section class="card" aria-labelledby="waiting-title">
        <h2 id="waiting-title">Waiting for you</h2>
        @if (waiting.items()?.length) {
          <ul>
            @for (item of waiting.items()!.slice(0, 5); track item.type + item.id) {
              <li>
                <pw-tile size="small" [icon]="item.byAi ? 'sparkle' : 'file'" [tint]="item.byAi ? 'violet' : 'blue'" />
                <a routerLink="/approvals" dir="auto">{{ item.title }}</a>
                @if (item.byAi) { <span class="badge ai">AI</span> }
              </li>
            }
          </ul>
          <p><a routerLink="/approvals">See all <span aria-hidden="true">→</span></a></p>
        } @else if (waiting.failed()) {
          <p role="alert" class="error">Could not load what waits for you. Reload the page.</p>
        } @else if (waiting.items() === null) {
          <p class="muted">Loading…</p>
        } @else {
          <pw-empty-state icon="sparkle" tint="amber" title="Nothing waits for you"
            hint="What your AI assistant or your team sends for approval shows up here." />
        }
      </section>
      @if (activity().length) {
        <section class="card" aria-labelledby="activity-title">
          <h2 id="activity-title">Recent activity</h2>
          <ul>
            @for (entry of activity(); track entry.id) {
              <li>
                <pw-tile size="small" [icon]="entry.icon" [tint]="entry.tint" />
                <span>{{ entry.text }}</span>
                <time class="muted" [attr.datetime]="entry.at">{{ entry.when }}</time>
              </li>
            }
          </ul>
        </section>
      }
    </div>
  `,
})
export class Home {
  private readonly api = inject(Api);
  private readonly auth = inject(Auth);
  protected readonly site = inject(Site);
  protected readonly waiting = inject(Waiting);
  protected readonly role = computed(() => this.auth.user()?.role);
  private readonly counts = signal<Counts>({ posts: "", pages: "", categories: "", menus: "" });
  private readonly entries = signal<AuditEntry[]>([]);

  protected readonly parts = computed<Part[]>(() => {
    const { posts, pages, categories, menus } = this.counts();
    const organises = mayOrganise(this.role());
    const parts: Part[] = [
      {
        ...{ title: "Content", hint: "what you write", icon: "file", tint: "violet" },
        ...{ count: [posts, categories].filter(Boolean).join(" · "), link: "Open content", path: "/posts" },
      },
      {
        ...{ title: "Pages", hint: "built from sections", icon: "layout", tint: "green" },
        ...{ count: pages, link: "Open pages", path: "/pages" },
      },
      {
        ...{ title: "Menu", hint: "how visitors move", icon: "lines", tint: "amber", count: menus },
        ...(organises
          ? { link: "Edit menu", path: "/settings/menus" }
          : { link: "See it on the website", path: "/edit" }),
      },
      {
        ...{ title: "Look", hint: "one style for all", icon: "palette", tint: "pink" },
        ...{ count: "Colours, fonts, corners", link: "Open look", path: "/edit" },
      },
    ];
    return parts;
  });

  protected readonly activity = computed(() =>
    (mayManageSettings(this.role()) ? this.entries() : []).map((e) => ({
      id: e.id,
      at: e.createdAt,
      when: shortTime(e.createdAt),
      ...activityWords(e.action),
    })),
  );

  constructor() {
    this.load();
  }

  /** Each number comes on its own: one that cannot load leaves its line empty, the screen still works. */
  protected load(): void {
    void this.waiting.load();
    this.fill("posts", async () => count(sizeOf(await listPosts(this.api)), "post", "posts"));
    this.fill("pages", async () => count(sizeOf(await listPages(this.api)), "page", "pages"));
    this.fill("categories", async () =>
      count((await listCategories(this.api)).length, "category", "categories"),
    );
    this.fill("menus", async () => count((await listMenus(this.api)).length, "menu", "menus"));
    if (mayManageSettings(this.role()))
      readActivity(this.api).then(
        (entries) => this.entries.set(entries),
        () => {},
      );
  }

  private fill(key: keyof Counts, read: () => Promise<string>): void {
    read().then(
      (text) => this.counts.update((all) => ({ ...all, [key]: text })),
      () => {},
    );
  }
}

const shortTime = (iso: string) =>
  new Date(iso).toLocaleString(document.documentElement.lang, {
    ...{ month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" },
  });
