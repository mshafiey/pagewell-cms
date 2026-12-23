import { Component, computed, effect, inject, output, signal } from "@angular/core";
import { RouterLink } from "@angular/router";
import { missingIn, siteChecks } from "@pagewell/core/site-check";
import { listNameIn, type Page } from "@pagewell/schemas";
import { mainLocale, siteLocales } from "../../shared/site-languages";
import { Button } from "../../shared/ui/button";
import { ConfirmService } from "../../shared/ui/confirm-dialog";
import { Icon } from "../../shared/ui/icon";
import { type TabItem, Tabs } from "../../shared/ui/tabs";
import { ToastService } from "../../shared/ui/toast";
import { LinkOptionsStore } from "../links/link-options.store";
import { ListsStore } from "../lists/lists.store";
import { blankPageChanges } from "../pages/templates";
import { EditStore } from "./edit.store";
import { newBlockId } from "./new-id";
import { PartEditStore } from "./part-edit.store";

const TABS: TabItem[] = [
  { id: "pages", label: "Pages" },
  { id: "posts", label: "Posts" },
  { id: "content", label: "Content" },
  { id: "check", label: "Check" },
];
const SHOWN_POSTS = 8;
const CHECKING = "Checking your lists and menus…";
const ALL_GOOD = "Nothing to check: every list has entries and every page has a menu link.";
const NO_MENUS =
  "Every list has entries. The menus could not be read, so menu links are not checked. Try again.";
const PAGE_ADDED = "Page added, and linked in your menu.";
const REMOVE_PAGE =
  "Menu links to it go nowhere until you change them. It stays on the live site until you apply, and you can undo it.";

/** "Your website" (31.14): what it has, open or make a page, and what is empty or opened from nowhere. */
@Component({
  selector: "pw-website-tabs",
  imports: [Button, Icon, RouterLink, Tabs],
  template: `
    <pw-tabs [tabs]="tabs" [(selected)]="tab">
      @switch (tab()) {
        @case ("pages") {
          <ul class="flex flex-col gap-1">
            @for (p of pages(); track p.id) {
              <li class="flex items-center gap-2">
                <button type="button" class="pw-press min-w-0 flex-1 truncate rounded-lg px-2 py-2 text-start text-sm hover:bg-subtle" (click)="openPage.emit(p.id)"><bdi>{{ store.nameOf(p) }}</bdi></button>
                @if (!p.isHome) { <button pwButton variant="ghost" size="sm" type="button" [attr.aria-label]="'Remove ' + store.nameOf(p)" (click)="remove(p)">Remove</button> }
              </li>
            }
          </ul>
          <div class="mt-3 flex flex-wrap gap-2">
            <button pwButton variant="secondary" size="sm" type="button" (click)="newPage()"><pw-icon name="plus" class="size-4" />New page</button>
          </div>
          <p class="mt-2 text-xs text-fg-muted">A new or removed page is in your test preview until you apply it.</p>
        }
        @case ("posts") {
          <ul class="flex flex-col gap-1">
            @for (p of posts(); track p.id) {
              <li><a class="pw-press block truncate rounded-lg px-2 py-2 text-sm hover:bg-subtle" [routerLink]="['/posts', p.id]"><bdi>{{ p.name }}</bdi></a></li>
            } @empty {
              <li class="text-sm text-fg-muted">No post yet.</li>
            }
          </ul>
          <div class="mt-3 flex flex-wrap gap-2">
            <a pwButton variant="ghost" size="sm" routerLink="/posts">All posts</a>
            <a pwButton variant="secondary" size="sm" routerLink="/posts/new"><pw-icon name="plus" class="size-4" />Write a post</a>
            <a pwButton variant="ghost" size="sm" routerLink="/settings/categories">Categories</a>
          </div>
        }
        @case ("content") {
          <ul class="flex flex-col gap-1">
            @for (l of lists(); track l.id) {
              <li><a class="pw-press flex justify-between gap-2 rounded-lg px-2 py-2 text-sm hover:bg-subtle" routerLink="/lists" [queryParams]="{ list: l.id }"><bdi class="truncate">{{ l.name }}</bdi><span class="text-fg-muted">{{ l.count }}</span></a></li>
            } @empty {
              <li class="text-sm text-fg-muted">No list yet.</li>
            }
          </ul>
          <a pwButton variant="secondary" size="sm" class="mt-3" routerLink="/lists"><pw-icon name="plus" class="size-4" />New list</a>
        }
        @case ("check") {
          <ul class="flex flex-col gap-2 text-sm">
            @for (c of checks(); track c.id) {
              <li class="rounded-lg bg-subtle px-3 py-2"><bdi class="font-semibold">{{ c.name }}</bdi><span class="block text-fg-muted">{{ c.note }}</span></li>
            } @empty {
              <li class="text-fg-muted">{{ checkNote() }}</li>
            }
          </ul>
        }
      }
    </pw-tabs>
    @if (edit.problem(); as p) { <p role="alert" class="mt-3 text-sm text-danger">{{ p }}</p> }
  `,
})
export class WebsiteTabs {
  /** Show this page in the editor. */
  readonly openPage = output<string>();
  protected readonly store = inject(EditStore);
  protected readonly edit = inject(PartEditStore);
  private readonly listsStore = inject(ListsStore);
  private readonly links = inject(LinkOptionsStore);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);
  protected readonly tabs = TABS;
  protected readonly tab = signal("pages");
  protected readonly pages = this.store.pages;

  protected readonly posts = computed(() =>
    (this.links.options()?.items ?? []).filter((i) => i.kind === "post").slice(0, SHOWN_POSTS),
  );
  protected readonly lists = computed(() =>
    (this.listsStore.lists() ?? []).map((l) => ({
      id: l.id,
      name: listNameIn(l.texts, this.store.locale(), mainLocale()),
      count: l.entries,
      used: l.usedOn.length > 0,
    })),
  );
  /** A list with nothing in it, or not shown anywhere; a page no menu link opens (the AI's check_website too). */
  protected readonly checks = computed(() =>
    siteChecks(
      this.lists().map((l) => ({ id: l.id, name: l.name, entries: l.count, used: l.used })),
      this.pages().map((p) => ({
        id: p.id,
        name: this.store.nameOf(p),
        isHome: p.isHome,
        ...(missingIn(p.translations, this.store.locale()) && { missing: true }),
      })),
      this.inMenu(),
    ),
  );
  private readonly inMenu = signal<Set<string> | null>(null);
  /** S7 (31.24): until the menus are read, nothing may be said about menu links. */
  private readonly menusRead = signal<"wait" | "done">("wait");
  protected readonly checkNote = computed(() => {
    if (this.menusRead() === "wait") return CHECKING;
    if (!this.inMenu()) return NO_MENUS;
    return ALL_GOOD;
  });

  constructor() {
    // A page's name may have changed since the list was read (31.16).
    void this.store.loadPages().catch(() => undefined);
    if (!this.listsStore.lists()) void this.listsStore.load().catch(() => undefined);
    if (!this.links.options()) void this.links.load();
    // Read again each time Check opens: a menu link may have changed since (S7, 31.24: from the test preview).
    effect(() => {
      if (this.tab() !== "check") return;
      this.menusRead.set("wait");
      // The lists and pages are read again too: Check tells what the test preview has now.
      const others = [this.listsStore.load(), this.store.loadPages()].map((p) => p.catch(() => undefined));
      const locale = this.store.locale();
      void Promise.all([this.links.menuPages(locale), ...others]).then(([ids]) => {
        this.inMenu.set(ids ?? null);
        this.menusRead.set("done");
      });
    });
  }

  /** One step: the page with a starting section, and its link in every language's main menu (31.17). */
  protected async newPage(): Promise<void> {
    const locales = siteLocales();
    const { id, changes } = blankPageChanges({ locales, newId: newBlockId });
    const menus = locales.map((l) => `menu:main:${l}`);
    if (!(await this.edit.saveSite(changes, menus))) return;
    await this.store.loadPages();
    this.openPage.emit(id);
    this.toast.show(PAGE_ADDED, "success");
  }

  protected async remove(page: Page): Promise<void> {
    const sure = await this.confirm.ask({
      title: "Remove this page?",
      message: REMOVE_PAGE,
      confirmLabel: "Remove",
      danger: true,
    });
    if (sure && (await this.edit.saveSite([{ op: "remove_page", page: page.id }], [`page:${page.id}`])))
      await this.store.loadPages();
  }
}
