import { Component, computed, effect, inject, input, linkedSignal, output, untracked } from "@angular/core";
import { Router } from "@angular/router";
import type { Locale, Media, MenuTarget, RichTextDoc } from "@pagewell/schemas";
import { firstValueFrom } from "rxjs";
import { directionOf, LANGUAGES, mainLocale, siteLocales } from "../../shared/site-languages";
import { Button } from "../../shared/ui/button";
import { UiDialog } from "../../shared/ui/dialog";
import { Control, FormField } from "../../shared/ui/form-field";
import { Icon } from "../../shared/ui/icon";
import { type TabItem, Tabs } from "../../shared/ui/tabs";
import { LinkOptionsStore } from "../links/link-options.store";
import { LinkPicker } from "../links/link-picker";
import { hrefOf, linkTitle, targetOf } from "../links/links.logic";
import { MediaStore, mediaUrl } from "../media/media.store";
import { MediaPicker } from "../media/media-picker";
import { STARTER_WORDS } from "../pages/starter-words";
import { EditStore } from "./edit.store";
import { PartEditStore } from "./part-edit.store";
import type { MenuLinkSource } from "./part-source-site";
import { RichWords, type RichWordsData } from "./rich-words";
import { SectionActions } from "./section-actions";

/** M2 (31.24): what Remove does to a link that opens a page. */
const REMOVE_EVERYWHERE = "Removes the links to this page in the menus of every language. You can undo it.";
const MENU_TABS: TabItem[] = [
  { id: "move", label: "Move" },
  { id: "more", label: "More" },
];
const TABS: Record<"words" | "photo" | "link", TabItem> = {
  words: { id: "words", label: "Words" },
  photo: { id: "photo", label: "Photo" },
  link: { id: "link", label: "Link" },
};

/** What can be changed on the chosen part: its words, its photo, where it leads (31.11). */
@Component({
  selector: "pw-part-tabs",
  imports: [Button, Control, FormField, Icon, LinkPicker, Tabs],
  template: `
    @if (tabs().length > 0) {
      <pw-tabs [tabs]="tabs()" [(selected)]="tab">
        @switch (tab()) {
          @case ("words") {
            @if (source().words; as words) {
              @if (words.doc) {
                <p class="text-sm text-fg-muted">This text can have headings, lists and photos.</p>
                <button pwButton variant="secondary" size="sm" type="button" class="mt-2" (click)="writeDoc(words.doc)">Write this text</button>
              } @else {
                <pw-form-field [label]="wordsLabel()">
                  <textarea pwTextarea rows="3" [dir]="dir()" [lang]="locale()" [placeholder]="words.instead" [value]="words.text"
                    (input)="typed($any($event.target).value)" (blur)="edit.flush()"></textarea>
                </pw-form-field>
                <p class="mt-2 text-xs text-fg-muted">{{ onPage() ? "Or click the words on the page again and type there. " : "" }}Other languages keep their own words.</p>
              }
            }
          }
          @case ("photo") {
            <div class="flex items-center gap-3">
              @if (photoUrl(); as url) { <img [src]="url" alt="" class="h-20 w-28 rounded-xl object-cover" /> }
              <button pwButton variant="secondary" size="sm" type="button" (click)="pickPhoto()"><pw-icon name="image" class="size-4" />{{ source().photo?.id ? "Choose another photo" : "Choose a photo" }}</button>
            </div>
            <p class="mt-2 text-xs text-fg-muted">Changes in all languages.</p>
          }
          @case ("move") {
            @if (source().menuLink; as m) {
              <div class="flex flex-wrap gap-2">
                <button pwButton variant="secondary" size="sm" type="button" [disabled]="m.first" (click)="moveLink(m, -1)"><pw-icon name="up" class="size-4" />Earlier</button>
                <button pwButton variant="secondary" size="sm" type="button" [disabled]="m.last" (click)="moveLink(m, 1)"><pw-icon name="down" class="size-4" />Later</button>
              </div>
              <p class="mt-2 text-xs text-fg-muted">Only in this language: every language has its own menu.</p>
            }
          }
          @case ("more") {
            @if (source().menuLink; as m) {
              <div class="flex flex-wrap gap-2">
                <button pwButton variant="secondary" size="sm" type="button" (click)="addLink(m, false)"><pw-icon name="plus" class="size-4" />Add a link after it</button>
                @if (m.canHaveBelow) { <button pwButton variant="secondary" size="sm" type="button" (click)="addLink(m, true)"><pw-icon name="plus" class="size-4" />Add a link below it</button> }
                <button pwButton variant="danger" size="sm" type="button" (click)="removeLink(m)">Remove</button>
              </div>
              <p class="mt-2 text-xs text-fg-muted">{{ removeNote() }}</p>
            }
          }
          @case ("link") {
            @if (source().link; as link) {
              @if (links.error(); as e) { <p role="alert" class="text-sm text-danger">{{ e }}</p> }
              <pw-link-picker [value]="target()" [optional]="link.optional" (changed)="setLink($event)" />
              <div class="mt-3 flex flex-wrap items-center gap-2">
                <button pwButton variant="secondary" size="sm" type="button" [disabled]="!target()" (click)="go(target()!)">Go there</button>
                <span class="text-xs text-fg-muted">{{ link.note }}</span>
              </div>
            }
          }
        }
      </pw-tabs>
    }
    @if (edit.problem(); as p) { <p role="alert" class="mt-3 text-sm text-danger">{{ p }}</p> }
  `,
})
export class PartTabs {
  readonly locale = input.required<Locale>();
  readonly name = input.required<string>();
  /** The words can be typed on the page itself. */
  readonly onPage = input(false);
  /** "Go there" to a page of this website: the editor shows it. */
  readonly openPage = output<{ page: string; locale: Locale }>();

  protected readonly edit = inject(PartEditStore);
  protected readonly links = inject(LinkOptionsStore);
  private readonly media = inject(MediaStore);
  private readonly picker = inject(MediaPicker);
  private readonly dialog = inject(UiDialog);
  private readonly pages = inject(EditStore);
  private readonly router = inject(Router);
  private readonly sections = inject(SectionActions);

  protected readonly source = this.edit.source;
  protected readonly tabs = computed(() => [
    ...(Object.keys(TABS) as (keyof typeof TABS)[]).filter((k) => this.source()[k]).map((k) => TABS[k]),
    ...(this.source().menuLink ? MENU_TABS : []),
  ]);
  private readonly tabIds = computed(() =>
    this.tabs()
      .map((t) => t.id)
      .join(" "),
  );
  /** Stays on its tab while the part is saved and read again. */
  protected readonly tab = linkedSignal<string, string>({
    source: this.tabIds,
    computation: (ids, before) => {
      const all = ids.split(" ");
      return before && all.includes(before.value) ? before.value : (all[0] ?? "words");
    },
  });
  protected readonly dir = computed(() => directionOf(this.locale()));
  protected readonly wordsLabel = computed(() => {
    const language = LANGUAGES.find((l) => l.id === this.locale())?.name ?? "";
    return `Words in ${language}`;
  });
  protected readonly target = computed(() => {
    const value = this.source().link?.value ?? null;
    const options = this.links.options();
    return value?.kind === "url" && options ? targetOf(value.href, options) : value;
  });
  protected readonly removeNote = computed(() =>
    this.source().link?.value?.kind === "page" && siteLocales().length > 1
      ? REMOVE_EVERYWHERE
      : "You can undo it.",
  );
  /** The address of the chosen part when it has a link; the same address again is no change. */
  private readonly linkAt = computed(() => (this.source().link ? this.edit.address() : null));
  protected readonly photoUrl = linkedSignal<string, string | null>({
    source: () => this.source().photo?.id ?? "",
    computation: () => null,
  });

  constructor() {
    effect(() => {
      const id = this.source().photo?.id;
      if (id) untracked(() => void this.showPhoto(id));
    });
    effect(() => {
      // Read again for each link: a page made or a phone saved a moment ago is offered at once (31.24 S3).
      if (this.linkAt()) untracked(() => void this.links.load());
    });
  }

  private async showPhoto(id: string): Promise<void> {
    const photo = await this.media.get(id).catch(() => null);
    if (photo && this.source().photo?.id === id) this.photoUrl.set(thumb(photo));
  }

  protected typed(value: string): void {
    this.edit.typeWords(value);
  }

  /** A new link with words to write over; it is chosen at once. */
  protected async addLink(m: MenuLinkSource, below: boolean): Promise<void> {
    const { changes, address } = m.add(STARTER_WORDS[this.locale()].starter, below);
    if (await this.edit.save(changes)) this.sections.choose(address);
  }

  protected async moveLink(m: MenuLinkSource, by: -1 | 1): Promise<void> {
    const { changes, address } = m.move(by);
    if (await this.edit.save(changes)) this.sections.choose(address);
  }

  /** A link to a page leaves every language's menu (31.24 M2); a link elsewhere only this language's. */
  protected async removeLink(m: MenuLinkSource): Promise<void> {
    const target = this.source().link?.value;
    const menu = this.edit.address()?.match(/^menu:([^.]+)/)?.[1];
    const page = target?.kind === "page" ? target.id : undefined;
    const done = page && menu ? this.edit.removeMenuLink(m.remove(), menu, page) : this.edit.save(m.remove());
    if (await done) this.sections.choose(null);
  }

  /** A post, a category and other websites open in their own place. */
  protected async go(target: MenuTarget): Promise<void> {
    await this.edit.flush();
    const options = this.links.options();
    const href = options ? hrefOf(target, this.locale(), mainLocale(), options) : undefined;
    const page = href ? this.pages.pageAt(href) : undefined;
    if (page) this.openPage.emit(page);
    else if (target.kind === "post") void this.router.navigate(["/posts", target.id]);
    else if (target.kind === "category") void this.router.navigate(["/settings/categories"]);
    // Only another website opens from here; a phone number or a map belongs to a phone.
    else if (href && /^https?:\/\//.test(href)) window.open(href, "_blank", "noopener");
  }

  protected async writeDoc(doc: RichTextDoc): Promise<void> {
    const words = this.source().words;
    const data: RichWordsData = { title: this.name(), doc };
    const next = await firstValueFrom(this.dialog.open<RichTextDoc>(RichWords, data).closed);
    if (next && words) await this.edit.save(words.set(next));
  }

  protected async pickPhoto(): Promise<void> {
    const photo = this.source().photo;
    const chosen = await this.picker.pick();
    if (chosen && photo && chosen.id !== photo.id) await this.edit.save(photo.set(chosen.id));
  }

  protected async setLink(target: MenuTarget | null): Promise<void> {
    const [link, options] = [this.source().link, this.links.options()];
    if (!link || !options) return;
    const main = mainLocale();
    const hrefIn = (l: Locale) => (target ? hrefOf(target, l, main, options) : undefined);
    const titleIn = (l: Locale) => (target ? linkTitle(target, l, options) : undefined);
    await this.edit.save(link.set(target, { hrefIn, titleIn }));
  }
}

const thumb = (m: Media) => mediaUrl(m, m.variants.includes(480) ? 480 : undefined);
