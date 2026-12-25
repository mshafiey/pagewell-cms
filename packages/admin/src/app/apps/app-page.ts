import {
  ChangeDetectionStrategy,
  Component,
  computed,
  type ElementRef,
  effect,
  inject,
  type OnDestroy,
  signal,
  viewChild,
} from "@angular/core";
import { toSignal } from "@angular/core/rxjs-interop";
import { Title } from "@angular/platform-browser";
import { ActivatedRoute, Router } from "@angular/router";
import type { AdminPageHandle, OpenAdminPage, PluginAdminPage } from "@pagewell/schemas";
import type { HoldsWork } from "../core/unsaved.guard";
import { siteOrigin } from "../shared/live-site";
import { adminPages } from "./apps.api";
import { InstalledApps } from "./installed-apps";
import { screenOfLink } from "./screen-link";

const filesOf = (plugin: string) => `/app-pages/${encodeURIComponent(plugin)}/`;

/** Adds a stylesheet and waits for it, so the page never shows without its look. */
const addStyle = (place: HTMLElement, href: string) =>
  new Promise<void>((resolve, reject) => {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = href;
    link.onload = () => resolve();
    link.onerror = reject;
    place.append(link);
  });

/**
 * A page an app draws itself (ADR 0102): the menu stays, and the app's script fills the middle. The script is a file
 * of the website's own build, never an address from data.
 */
@Component({
  selector: "pw-app-page",
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { "(click)": "follow($event)", "(window:beforeunload)": "warn($event)" },
  template: `
    @if (failed()) { <p role="alert" class="error">This page did not load. Reload it to try again.</p> }
    <div #place></div>
  `,
})
export class AppPage implements HoldsWork, OnDestroy {
  private readonly router = inject(Router);
  private readonly tab = inject(Title);
  private readonly apps = inject(InstalledApps);
  private readonly place = viewChild.required<ElementRef<HTMLElement>>("place");
  /** From the path only: an input of this component would also take `?item=` of the address. */
  private readonly params = toSignal(inject(ActivatedRoute).paramMap, { requireSync: true });
  private readonly plugin = computed(() => this.params().get("plugin") ?? "");
  private readonly name = computed(() => this.params().get("screen") ?? "");
  protected readonly failed = signal(false);
  private readonly page = computed(
    () =>
      adminPages(this.apps.list()).find((l) => l.plugin === this.plugin() && l.page.name === this.name())
        ?.page,
  );
  private open: AdminPageHandle | undefined;
  /** What the open page shows now, so an address it changed itself does not open it again. */
  private shown = "";
  /** Counts the pages opened here: one the person left cannot change the tab or the address any more. */
  private turn = 0;
  private keeping = false;

  constructor() {
    effect(() => {
      const page = this.page();
      const item = this.params().get("item");
      const at = this.address(item);
      if (page && at !== this.shown) void this.start(at, page, item);
    });
  }

  unsaved(): boolean {
    return !this.keeping && (this.open?.unsaved?.() ?? false);
  }

  ngOnDestroy(): void {
    this.turn++;
    this.open?.close?.();
  }

  private async start(at: string, page: PluginAdminPage, item: string | null): Promise<void> {
    this.open?.close?.();
    this.open = undefined;
    this.shown = at;
    const turn = ++this.turn;
    const isOpen = () => turn === this.turn;
    this.failed.set(false);
    this.tab.setTitle(page.label);
    const files = filesOf(this.plugin());
    const host = document.createElement("div");
    host.hidden = true;
    const place = this.place().nativeElement;
    place.replaceChildren(host);
    try {
      const [{ open }] = await Promise.all([
        import(/* @vite-ignore */ files + page.script) as Promise<{ open: OpenAdminPage<HTMLElement> }>,
        page.style && addStyle(place, files + page.style),
      ]);
      if (!isOpen()) return; // The person went on before it loaded.
      host.hidden = false;
      this.open = open(host, {
        name: this.name(),
        item,
        admin: new URL(document.baseURI).pathname,
        site: siteOrigin(),
        go: (path) => void (isOpen() && this.router.navigateByUrl(path)),
        keep: (to) => void (isOpen() && this.keep(to)),
        title: (text) => void (isOpen() && this.tab.setTitle(text)),
      });
    } catch {
      if (isOpen()) this.failed.set(true);
    }
  }

  private address(item: string | null): string {
    const parts = [this.plugin(), this.name(), ...(item === null ? [] : [item])];
    return `/apps/${parts.map(encodeURIComponent).join("/")}`;
  }

  private async keep(item: string): Promise<void> {
    const before = this.shown;
    this.shown = this.address(item);
    this.keeping = true;
    const moved = await this.router.navigateByUrl(this.shown, { replaceUrl: true });
    this.keeping = false;
    if (!moved) this.shown = before;
  }

  /** A plain click on a link to another screen changes only the middle, as in the menu. */
  protected follow(event: MouseEvent): void {
    const path = screenOfLink(event, document.baseURI);
    if (path === null) return;
    event.preventDefault();
    void this.router.navigateByUrl(path);
  }

  protected warn(event: BeforeUnloadEvent): void {
    if (this.unsaved()) event.preventDefault();
  }
}
