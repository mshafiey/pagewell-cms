import { Component, computed, inject, input, model, output } from "@angular/core";
import { RouterLink } from "@angular/router";
import type { Locale } from "@pagewell/schemas";
import { liveSiteUrl } from "../../shared/live-site";
import type { Running } from "../../shared/running";
import { SiteDraftStore } from "../../shared/site-draft.store";
import { languageLabel, languageShort, siteLocales } from "../../shared/site-languages";
import { Button } from "../../shared/ui/button";
import { FOCUS_RING } from "../../shared/ui/focus";
import { Icon } from "../../shared/ui/icon";
import { IconButton } from "../../shared/ui/icon-button";
import { Menu, MenuItem, MenuTrigger } from "../../shared/ui/menu";
import { EditStore } from "./edit.store";
import { FRONT_PAGE } from "./parts.logic";

export type Device = "phone" | "computer";

/** The bar of the editor: pages, undo, Apply, languages, phone or computer, look only. On a phone it has two rows. */
@Component({
  selector: "pw-edit-bar",
  imports: [Button, Icon, IconButton, Menu, MenuItem, MenuTrigger, RouterLink],
  host: { class: "contents" },
  templateUrl: "./edit-bar.html",
})
export class EditBar {
  readonly pageName = input.required<string>();
  readonly running = input.required<Running>();
  readonly device = model.required<Device>();
  readonly editing = input.required<boolean>();
  /** "front" or a page id. */
  readonly openPage = output<string>();
  readonly language = output<Locale>();
  readonly undo = output<void>();
  readonly redo = output<void>();
  readonly apply = output<void>();
  readonly look = output<void>();
  /** Brand and theme of the whole website (31.13, 32.9a). */
  readonly colours = output<void>();
  /** Everything the website has, and what to check (31.14). */
  readonly website = output<void>();

  protected readonly store = inject(EditStore);
  protected readonly draft = inject(SiteDraftStore);
  protected readonly hasHome = computed(() => this.store.pages().some((p) => p.isHome));
  protected readonly frontPage = FRONT_PAGE;
  /** 31.24 S10: the live website in a new tab, at the page on the screen. */
  protected readonly liveHref = computed(() => liveSiteUrl(this.store.livePath()));
  protected readonly languages = siteLocales;
  protected readonly languageLabel = languageLabel;
  protected readonly languageShort = languageShort;
  protected readonly devices: { id: Device; label: string }[] = [
    { id: "phone", label: "Phone" },
    { id: "computer", label: "Computer" },
  ];
  protected readonly segment = "inline-flex rounded-xl bg-fg/5 p-0.5";
  protected readonly segmentButton =
    `pw-press inline-flex min-h-10 min-w-9 items-center justify-center gap-1.5 rounded-lg px-2 text-sm font-medium aria-pressed:bg-surface aria-pressed:text-primary-soft-fg aria-pressed:shadow-sm ${FOCUS_RING}`;
}
