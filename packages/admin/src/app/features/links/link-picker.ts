import { Component, computed, inject, input, linkedSignal, output } from "@angular/core";
import type { MenuTarget } from "@pagewell/schemas";
import { Control, FormField } from "../../shared/ui/form-field";
import { LinkOptionsStore } from "./link-options.store";
import { FRONT, type Linkable, linkKind, mapLink, phoneLink } from "./links.logic";

const GROUPS: { kind: Linkable["kind"]; label: string }[] = [
  { kind: "page", label: "Pages" },
  { kind: "post", label: "Posts" },
  { kind: "category", label: "Categories" },
];
const WEB = /^https?:\/\/[^\s/]+\.[^\s]+$/i;

/** "When someone taps it, open": content by its name, the map, the phone or a web address. The parent loads the options. */
@Component({
  selector: "pw-link-picker",
  imports: [Control, FormField],
  template: `
    <pw-form-field label="When someone taps it, open">
      <select pwSelect (change)="pick($any($event.target).value)">
        @if (isGone()) { <option value="keep" selected disabled>(removed)</option> }
        @if (needsFront()) { <option value="front" [selected]="choice() === 'front'">Front page</option> }
        @for (g of groups(); track g.label) {
          <optgroup [label]="g.label">
            @for (i of g.items; track i.id) { <option [value]="i.id" [selected]="choice() === i.id">{{ i.name }}</option> }
          </optgroup>
        }
        <optgroup label="Other">
          <option value="map" [selected]="choice() === 'map'" [disabled]="!map()">{{ map() ? "The map with your address" : "The map (write your address in Settings first)" }}</option>
          <option value="phone" [selected]="choice() === 'phone'" [disabled]="!phone()">{{ phone() ? "Call your phone number" : "Call you (write your phone number in Settings first)" }}</option>
          <option value="web" [selected]="choice() === 'web'">Another website</option>
          @if (optional()) { <option value="nothing" [selected]="choice() === 'nothing'">Nothing</option> }
        </optgroup>
      </select>
    </pw-form-field>
    @if (choice() === 'web') {
      <div class="mt-3">
        <pw-form-field label="Website address" [error]="webError()">
          <input pwInput type="url" inputmode="url" dir="ltr" placeholder="https://example.com" [value]="web()" (change)="writeWeb($any($event.target).value)" />
        </pw-form-field>
      </div>
    }
  `,
})
export class LinkPicker {
  readonly value = input.required<MenuTarget | null>();
  /** A link that must be there has no "Nothing". */
  readonly optional = input(true);
  readonly changed = output<MenuTarget | null>();

  private readonly store = inject(LinkOptionsStore);
  private readonly items = computed(() => this.store.options()?.items ?? []);
  protected readonly groups = computed(() =>
    GROUPS.map(({ kind, label }) => ({ label, items: this.items().filter((i) => i.kind === kind) })).filter(
      (g) => g.items.length > 0,
    ),
  );
  protected readonly needsFront = computed(() => !this.items().some((i) => i.isHome));
  protected readonly map = computed(() => {
    const address = this.store.options()?.address;
    return address ? mapLink(address) : stored(this.value(), "map");
  });
  protected readonly phone = computed(
    () => phoneLink(this.store.options()?.phone ?? "") || stored(this.value(), "phone"),
  );

  /** The option that is on: an id, or one of the words of the "Other" group. */
  protected readonly choice = linkedSignal(() => {
    const target = this.value();
    if (target && target.kind !== "url") return target.id;
    const kind = linkKind(target);
    return kind === "site" ? "front" : kind;
  });
  protected readonly isGone = computed(() => {
    const target = this.value();
    if (!this.store.options() || !target || target.kind === "url") return false;
    return this.choice() === target.id && !this.items().some((i) => i.id === target.id);
  });
  protected readonly web = linkedSignal(() => {
    const target = this.value();
    return target?.kind === "url" && linkKind(target) === "web" ? target.href : "";
  });
  protected readonly webError = linkedSignal({
    source: this.value,
    computation: () => undefined as string | undefined,
  });

  protected pick(choice: string): void {
    this.choice.set(choice);
    if (choice === "web") return;
    const others: Record<string, MenuTarget | null> = {
      nothing: null,
      front: FRONT,
      map: { kind: "url", href: this.map() },
      phone: { kind: "url", href: this.phone() },
    };
    const item = this.items().find((i) => i.id === choice);
    this.changed.emit(item ? { kind: item.kind, id: item.id } : (others[choice] ?? null));
  }

  /** People leave out "https://". A path of this website is kept as it is. */
  protected writeWeb(text: string): void {
    const typed = text.trim();
    const href = /^(https?:|\/(?!\/))/i.test(typed) ? typed : `https://${typed}`;
    this.web.set(typed);
    const isGood = href.startsWith("/") || WEB.test(href);
    this.webError.set(isGood ? undefined : "Write an address like https://example.com");
    if (isGood) this.changed.emit({ kind: "url", href });
  }
}

const stored = (target: MenuTarget | null, kind: "map" | "phone") =>
  target?.kind === "url" && linkKind(target) === kind ? target.href : "";
