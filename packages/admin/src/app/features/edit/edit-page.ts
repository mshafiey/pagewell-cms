import {
  afterRenderEffect,
  Component,
  computed,
  type ElementRef,
  effect,
  inject,
  type OnDestroy,
  type OnInit,
  signal,
  viewChild,
} from "@angular/core";
import { ActivatedRoute, Router } from "@angular/router";
import type { Locale } from "@pagewell/schemas";
import { editStart, rememberEditPlace } from "../../shared/edit-place";
import { mainLocale, siteLocales } from "../../shared/site-languages";
import { Button } from "../../shared/ui/button";
import { EmptyState } from "../../shared/ui/empty-state";
import { ToastService } from "../../shared/ui/toast";
import { SettingsStore } from "../settings/settings.store";
import { AiBar } from "./ai-bar";
import { EditStore } from "./edit.store";
import { type Device, EditBar } from "./edit-bar";
import { EditCanvas, type Pick, type Placed } from "./edit-canvas";
import { EditSteps } from "./edit-steps";
import { PART_COLOURS } from "./frame-style";
import { LookTabs } from "./look-tabs";
import { PartCard } from "./part-card";
import { PartEditStore } from "./part-edit.store";
import { PartTabs } from "./part-tabs";
import { describePart, SITE_ADDRESS, WEBSITE_ADDRESS } from "./parts.logic";
import { PHONE_MAX } from "./place.logic";
import { Places } from "./places";
import { SectionActions } from "./section-actions";
import { SectionTabs } from "./section-tabs";
import { WebsiteTabs } from "./website-tabs";

const NO_PAGES = "The list of pages could not be loaded. Open this screen again.";
const NOT_IN_LANGUAGE =
  "Visitors who read this language don’t see it yet. It starts with the main language’s words, also in its menu link; type over them.";

/** Edit my website (31.10): the website itself is the editor. Click a part to see what it is and where it comes from. */
@Component({
  selector: "pw-edit-page",
  imports: [
    AiBar,
    Button,
    EditBar,
    EditCanvas,
    EmptyState,
    PartCard,
    PartTabs,
    SectionTabs,
    LookTabs,
    WebsiteTabs,
  ],
  providers: [EditStore, PartEditStore, SectionActions, EditSteps],
  host: { class: "pw-kit flex h-dvh flex-col overflow-hidden", "(document:keydown)": "onKey($event)" },
  templateUrl: "./edit-page.html",
})
export class EditPage implements OnInit, OnDestroy {
  protected readonly store = inject(EditStore);
  protected readonly partEdit = inject(PartEditStore);
  protected readonly notInLanguage = NOT_IN_LANGUAGE;
  protected readonly sections = inject(SectionActions);
  protected readonly siteAddress = SITE_ADDRESS;
  protected readonly websiteAddress = WEBSITE_ADDRESS;
  private readonly settings = inject(SettingsStore);
  private readonly toast = inject(ToastService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  /** Undo, redo, apply and throw away. */
  protected readonly steps = inject(EditSteps);

  protected readonly colours = PART_COLOURS;

  protected readonly device = signal<Device>(innerWidth < PHONE_MAX ? "phone" : "computer");
  protected readonly editing = signal(true);
  protected readonly chosen = signal<Pick | null>(null);
  protected readonly placed = signal<Placed | null>(null);
  protected readonly places = new Places();
  protected readonly cardAt = this.places.cardAt;
  protected readonly tagAt = this.places.tagAt;

  /** Space for the page inside the stage. */
  private readonly space = signal(innerWidth);
  protected readonly width = computed(() =>
    this.device() === "phone" ? Math.min(408, this.space()) : Math.max(1040, Math.min(this.space(), 1280)),
  );
  protected readonly scale = computed(() => Math.min(1, this.space() / this.width()));

  protected readonly part = computed(() => {
    const preview = this.store.preview();
    const pick = this.chosen();
    return preview && pick && this.editing() ? describePart(pick.address, preview) : undefined;
  });
  protected readonly around = computed(() =>
    (this.placed()?.around ?? []).flatMap((address) => {
      const name = this.describe(address)?.name;
      return name ? [{ address, name }] : [];
    }),
  );
  private readonly describe = (address: string) => {
    const preview = this.store.preview();
    return preview ? describePart(address, preview) : undefined;
  };
  protected readonly reachOf = (address: string) => this.describe(address)?.reach;
  protected readonly emptyNote = (address: string) =>
    `${this.describe(address)?.name ?? "Section"}: nothing to show yet`;

  protected readonly canvas = viewChild(EditCanvas);
  private readonly stage = viewChild.required<ElementRef<HTMLElement>>("stage");
  private readonly card = viewChild<ElementRef<HTMLElement>>("card");
  private readonly tag = viewChild<ElementRef<HTMLElement>>("tag");
  private readonly cardBody = viewChild(PartCard);
  private readonly resize = new ResizeObserver(() => this.fit());

  constructor() {
    this.sections.choose = (address) => this.choose(address ? { address, nth: 0 } : null);
    effect(() => this.places.watch(this.card()?.nativeElement, () => this.canvas()?.measure()));
    // Runs again after the panel got its new content and size; `Places` keeps equal points, which stops the loop.
    afterRenderEffect({
      earlyRead: () => {
        this.part();
        this.around();
        this.places.place(this.placed()?.part ?? null, {
          stage: this.stage().nativeElement,
          card: this.card()?.nativeElement,
          tag: this.tag()?.nativeElement,
          rtl: this.placed()?.rtl ?? false,
          pageWidth: this.width() * this.scale(),
          isPhone: this.device() === "phone",
        });
      },
    });
  }

  ngOnInit(): void {
    this.resize.observe(this.stage().nativeElement);
    void this.init();
  }

  ngOnDestroy(): void {
    this.resize.disconnect();
    this.places.stop();
  }

  private async init(): Promise<void> {
    if (!this.settings.settings()) await this.settings.load();
    const { page, lang } = editStart(this.route.snapshot.queryParamMap, siteLocales());
    const pages = this.store.loadPages().catch(() => this.steps.failure.set(NO_PAGES));
    await Promise.all([pages, this.store.show(page, (lang as Locale | undefined) ?? mainLocale())]);
  }

  private fit(): void {
    const { clientWidth } = this.stage().nativeElement;
    this.space.set(clientWidth - (innerWidth < PHONE_MAX ? 16 : 54));
    this.canvas()?.measure();
  }

  protected choose(pick: Pick | null): void {
    this.chosen.set(pick);
    void this.partEdit.choose(pick?.address ?? null);
    if (pick && innerWidth < PHONE_MAX) setTimeout(() => this.showPart());
  }

  /** On a phone the sheet covers the lower half, so the chosen part moves to the top. */
  private showPart(): void {
    const part = this.placed()?.part;
    if (!part) return;
    const stage = this.stage().nativeElement;
    stage.scrollTo({ top: stage.scrollTop + part.top - stage.getBoundingClientRect().top - 44 });
  }

  protected close(): void {
    const pick = this.chosen();
    this.choose(null);
    if (pick) this.canvas()?.focusPart(pick);
  }

  /** Another page starts at its top, with nothing chosen. */
  protected async open(page: string, locale: Locale = this.store.locale()): Promise<void> {
    this.choose(null);
    await this.partEdit.flush();
    await this.store.show(page, locale);
    this.stage().nativeElement.scrollTo({ top: 0 });
    this.remember();
  }

  protected async language(locale: Locale): Promise<void> {
    await this.partEdit.flush();
    await this.store.show(this.store.page(), locale);
    this.remember();
  }

  /** The address names the page, so a reload shows it again. */
  private remember(): void {
    // A page that could not be shown is not what a reload should open.
    if (this.store.problem()) return;
    const queryParams = { page: this.store.page(), lang: this.store.locale() };
    rememberEditPlace(queryParams);
    void this.router.navigate([], { relativeTo: this.route, queryParams, replaceUrl: true });
  }

  protected look(): void {
    this.editing.update((on) => !on);
    this.choose(null);
  }

  protected follow(href: string): void {
    // A place on this page: there is nowhere to go.
    if (href.startsWith("#")) return;
    const to = this.store.pageAt(href);
    if (to) void this.open(to.page, to.locale);
    else this.toast.show("This link works on the live website. The editor shows only your pages.");
  }

  protected onFrameKey(e: KeyboardEvent): void {
    // The part was just chosen with the keyboard: the panel is where to go on.
    if ((e.key === "Enter" || e.key === " ") && this.part()) setTimeout(() => this.cardBody()?.focus());
    this.onKey(e);
  }

  protected onKey(e: KeyboardEvent): void {
    const target = e.target as Element | null;
    // A dialog, a menu and a text field have these keys for themselves.
    if (target?.closest?.(".cdk-overlay-container, input, textarea, [contenteditable]")) return;
    if (e.key === "Escape" && this.chosen()) this.close();
    if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== "z") return;
    e.preventDefault();
    void (e.shiftKey ? this.steps.redo() : this.steps.undo());
  }
}
