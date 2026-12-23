import { ChangeDetectionStrategy, Component, computed, inject, signal } from "@angular/core";
import { Router, RouterLink } from "@angular/router";
import type { Locale } from "@pagewell/schemas";
import { Api } from "../../core/api";
import { readSettings } from "../../core/site-locales";
import { Button } from "../../shared/ui/button";
import { FOCUS_RING } from "../../shared/ui/focus";
import { Icon } from "../../shared/ui/icon";
import { Switch } from "../../shared/ui/switch";
import { TINT_CLASSES } from "../../shared/ui/tile";
import { markSetupSeen } from "./welcome.guard";
import {
  type Answers,
  LANGUAGES,
  menuOf,
  SITE_COLOURS,
  STEPS,
  stepDone,
  summary,
  TYPES,
  type TypeCard,
  toggleLocale,
  toInput,
} from "./welcome.logic";
import { WelcomeStore } from "./welcome.store";

/** First-time setup (13.11): name + languages, site type, ready. Full screen, outside the shell. */
@Component({
  selector: "pw-welcome-page",
  host: { class: "pw-kit block" },
  imports: [Button, Icon, RouterLink, Switch],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: "./welcome-page.html",
})
export class WelcomePage {
  protected readonly store = inject(WelcomeStore);
  private readonly router = inject(Router);
  protected readonly focusRing = FOCUS_RING;
  protected readonly tints = TINT_CLASSES;
  protected readonly types = TYPES;
  protected readonly languages = LANGUAGES;
  protected readonly site = SITE_COLOURS;
  protected readonly bars = Array.from({ length: STEPS }, (_, i) => i);

  protected readonly step = signal(0);
  protected readonly answers = signal<Answers>({
    name: "",
    locales: LANGUAGES.slice(0, 1).map((l) => l.id),
    type: "company",
    samples: false,
  });
  protected readonly canContinue = computed(() => stepDone(this.step(), this.answers()));
  protected readonly rows = computed(() => summary(this.answers()));
  protected readonly menu = computed(() => menuOf(this.answers().type));

  /** The owner chose languages: an answer of the server that comes late does not change them. */
  private choseLocales = false;

  constructor() {
    // Start from what the site has: its languages, and its name once somebody gave one.
    readSettings(inject(Api)).then(
      ({ version, settings, locales }) => {
        const main = settings.siteName.find((n) => n.locale === settings.defaultLocale)?.name;
        const name = version === "default" ? "" : (main ?? "");
        this.answers.update((a) => ({
          ...a,
          name: a.name || name,
          locales: this.choseLocales ? a.locales : locales,
        }));
      },
      () => undefined, // The questions work without it.
    );
  }

  protected set<K extends keyof Answers>(key: K, value: Answers[K]): void {
    this.answers.update((a) => ({ ...a, [key]: value }));
  }

  protected toggleLocale(id: Locale): void {
    this.choseLocales = true;
    this.set("locales", toggleLocale(this.answers().locales, id));
  }

  protected pickType(t: TypeCard): void {
    this.set("type", t.id);
  }

  protected next(): void {
    if (this.canContinue()) this.step.update((s) => Math.min(s + 1, STEPS - 1));
  }

  protected back(): void {
    this.step.update((s) => Math.max(s - 1, 0));
  }

  /** Skipped: not offered again in this browser; the dashboard still offers the sample site. */
  protected skip(event: Event): void {
    event.preventDefault();
    markSetupSeen();
    void this.router.navigateByUrl("/");
  }

  protected async finish(): Promise<void> {
    if (await this.store.finish(toInput(this.answers()))) await this.router.navigateByUrl("/");
  }
}
