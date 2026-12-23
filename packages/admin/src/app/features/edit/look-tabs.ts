import { Component, computed, inject, input, signal } from "@angular/core";
import { FONTS, pageColours, SETS } from "@pagewell/render";
import {
  COLOUR_SETS,
  FONT_PAIRS,
  type Locale,
  type Look,
  type LookPart,
  type SiteChange,
} from "@pagewell/schemas";
import { Segmented, type SegmentedOption } from "../../shared/ui/segmented";
import { type TabItem, Tabs } from "../../shared/ui/tabs";
import { MediaPicker } from "../media/media-picker";
import { PartEditStore } from "./part-edit.store";
import { ThemeTab } from "./theme-tab";

type ColourSet = (typeof COLOUR_SETS)[number];
type FontPair = (typeof FONT_PAIRS)[number];

const SET_NAMES: Record<ColourSet, string> = {
  tomato: "Tomato",
  mono: "Black and white",
  sea: "Sea",
  violet: "Violet",
  forest: "Forest",
  sun: "Sun",
  rose: "Rose",
  sand: "Sand",
};
const FONT_NAMES: Record<FontPair, string> = {
  modern: "Modern",
  classic: "Classic",
  friendly: "Friendly",
  paper: "Paper",
  studio: "Studio",
  clay: "Clay",
  moss: "Moss",
};
const TABS: TabItem[] = [
  { id: "brand", label: "Brand" },
  { id: "theme", label: "Theme" },
];
const MODES: SegmentedOption[] = [
  { id: "light", label: "Light" },
  { id: "dark", label: "Dark" },
];
const SIZES: SegmentedOption[] = [
  { id: "sm", label: "Small" },
  { id: "md", label: "Normal" },
  { id: "lg", label: "Large" },
];
const CORNERS: SegmentedOption[] = [
  { id: "sharp", label: "Sharp" },
  { id: "soft", label: "Soft" },
  { id: "round", label: "Round" },
];
const ALL = "Changes every page, in every language.";
/** The set a look without one gets when Light or Dark is chosen (the first one the tab shows as chosen). */
const FIRST_SET: ColourSet = "mono";

/**
 * Light or dark of the same set: an own accent stays, the set's own accent follows the mode. A look from before
 * the sets (31.13) has none, and its page colour does not follow the mode: it gets the set the tab shows.
 */
export function modeLook(look: Look, mode: "light" | "dark"): Partial<Look> {
  const set = look.set ?? FIRST_SET;
  const own = look.accent !== SETS[set][look.mode ?? "light"].accent;
  return { mode, ...(!look.set && { set }), ...(!own && { accent: SETS[set][mode].accent }) };
}

/** Brand (colours, letters, corners; 31.13, 32.9a) and Theme (32.9a). Each choice is one step of Undo. */
@Component({
  selector: "pw-look-tabs",
  imports: [Segmented, Tabs, ThemeTab],
  template: `
    @let l = look();
    <pw-tabs [tabs]="tabs" [(selected)]="tab">
      @switch (tab()) {
        @case ("brand") {
          <h3 class="text-sm font-semibold">Colours</h3>
          <div class="mt-2">
          @if (l.bg) {
            <p class="text-sm text-fg-muted">Your own page colour is used. Choose a set to go back to light and dark.</p>
          } @else {
            <pw-segmented label="Light or dark" [options]="modes" [selected]="mode()" (selectedChange)="useMode($any($event))" />
          }
          </div>
          <div class="mt-3 grid grid-cols-4 gap-2" role="group" aria-label="Colour sets">
            @for (s of sets; track s) {
              <button type="button" class="pw-press flex flex-col items-center gap-1 rounded-xl p-1.5 text-xs" [class.ring-2]="!l.bg && l.set === s" [class.ring-primary]="!l.bg && l.set === s"
                [attr.aria-pressed]="!l.bg && l.set === s" (click)="useSet(s, mode())">
                <svg viewBox="0 0 40 28" class="h-9 w-full rounded-lg ring-1 ring-border" aria-hidden="true">
                  <rect width="40" height="28" [attr.fill]="colours(s).bg" />
                  <rect x="5" y="6" width="20" height="4" rx="2" [attr.fill]="colours(s).ink" />
                  <rect x="5" y="15" width="12" height="7" rx="3" [attr.fill]="colours(s).accent" />
                </svg>
                <span class="truncate">{{ setName(s) }}</span>
              </button>
            }
          </div>
          <div class="mt-3 flex flex-wrap items-center gap-4 text-sm">
            <label class="flex items-center gap-2"><input type="color" class="size-9 rounded" [value]="l.accent" (change)="change({ accent: $any($event.target).value })" />Buttons and links</label>
            <label class="flex items-center gap-2"><input type="color" class="size-9 rounded" [value]="page()" (change)="change({ bg: $any($event.target).value })" />Page</label>
            @if (l.bg) { <button type="button" class="pw-press text-sm text-primary underline" (click)="change({ bg: null })">Use the set's page colour</button> }
          </div>
          <p class="mt-2 text-xs text-fg-muted">The text colour is chosen so it can always be read.</p>
          <h3 class="mt-5 text-sm font-semibold">Letters</h3>
          <div class="mt-2 flex flex-col gap-2" role="group" aria-label="Letters">
            @for (f of fonts; track f) {
              <button type="button" class="pw-press flex items-baseline justify-between gap-3 rounded-xl border border-border px-3 py-2 text-start" [class.border-primary]="l.font === f"
                [attr.aria-pressed]="l.font === f" (click)="change({ font: f })">
                <span class="font-semibold">{{ fontName(f) }}</span><span class="truncate text-xs text-fg-muted">{{ fontNote(f) }}</span>
              </button>
            }
          </div>
          <div class="mt-3"><pw-segmented label="Size of the text" [options]="sizes" [selected]="l.size" (selectedChange)="change({ size: $any($event) })" /></div>
          <p class="mt-2 text-xs text-fg-muted">Each language has letters that fit it.</p>
          <h3 class="mt-5 text-sm font-semibold">Corners</h3>
          <div class="mt-2"><pw-segmented label="Corners" [options]="corners" [selected]="l.corners" (selectedChange)="change({ corners: $any($event) })" /></div>
          <p class="mt-2 text-xs text-fg-muted">For buttons, photos and boxes.</p>
          <h3 class="mt-5 text-sm font-semibold">Logo</h3>
          <div class="mt-2 flex flex-wrap items-center gap-2">
            @if (l.logo) {
              <span class="text-sm">A logo is chosen.</span>
              <button type="button" class="pw-press text-sm text-primary underline" (click)="change({ logo: null })">Remove the logo</button>
            }
            <button type="button" class="pw-press rounded-lg border border-border px-3 py-1.5 text-sm" (click)="pickLogo()">{{ l.logo ? "Another logo" : "Choose a logo" }}</button>
          </div>
          <p class="mt-2 text-xs text-fg-muted">Your theme shows it at the top of the pages. Your AI can also ask you for it.</p>
          <p class="mt-3 text-xs text-fg-muted">{{ all }} Every theme uses these colours and letters.</p>
        }
        @case ("theme") {
          <pw-theme-tab />
        }
      }
    </pw-tabs>
    @if (edit.problem(); as p) { <p role="alert" class="mt-3 text-sm text-danger">{{ p }}</p> }
  `,
})
export class LookTabs {
  readonly part = input.required<LookPart>();
  readonly locale = input.required<Locale>();
  protected readonly edit = inject(PartEditStore);
  private readonly picker = inject(MediaPicker);
  protected readonly tabs = TABS;
  protected readonly tab = signal("brand");
  protected readonly modes = MODES;
  protected readonly sizes = SIZES;
  protected readonly corners = CORNERS;
  protected readonly all = ALL;
  protected readonly sets = COLOUR_SETS;
  protected readonly fonts = FONT_PAIRS;

  protected readonly look = computed(() => this.part().look);
  protected readonly mode = computed(() => this.look().mode ?? "light");
  protected readonly page = computed(() => pageColours(this.look()).bg);

  protected colours = (s: ColourSet) => SETS[s][this.mode()];
  protected setName = (s: ColourSet) => SET_NAMES[s];
  protected fontName = (f: FontPair) => FONT_NAMES[f];
  protected fontNote = (f: FontPair) => {
    const pair = FONTS[f][this.locale()];
    return pair.heading === pair.body ? pair.heading : `${pair.heading}, ${pair.body}`;
  };

  protected useMode(mode: "light" | "dark"): void {
    this.change(modeLook(this.look(), mode));
  }

  /** A set brings its page, text and accent colour; an own page colour gives way to it. */
  protected useSet(set: ColourSet, mode: "light" | "dark"): void {
    this.change({ set, mode, accent: SETS[set][mode].accent, bg: null });
  }

  /** A photo of the library becomes the logo, as one step of Undo (32.11). */
  protected async pickLogo(): Promise<void> {
    const photo = await this.picker.pick();
    if (photo) this.change({ logo: photo.id });
  }

  protected change(look: Partial<Look>): void {
    const change: SiteChange = { op: "set_look", look };
    void this.edit.save([change]);
  }
}
