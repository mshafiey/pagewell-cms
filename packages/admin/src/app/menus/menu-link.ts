import { ChangeDetectionStrategy, Component, computed, input, output } from "@angular/core";
import { dirOf } from "@pagewell/i18n";
import type { Locale } from "@pagewell/schemas";
import { TextField } from "../forms/text-field";
import { choiceOf, LABEL_MAX, type Linkable, linkChoices, nameOf, OTHER, targetOf } from "./link-choices";
import type { MenuRow } from "./menu-rows";

/** The problems of one link: of its words, and of the address it opens. */
export type LinkProblems = { label?: string; target?: string };

/** One link of a menu: what it opens and its words. It keeps nothing: every change goes out as the whole row. */
@Component({
  selector: "pw-menu-link",
  imports: [TextField],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: "stack" },
  styles: `
    :host {
      display: block;
    }
  `,
  template: `
    <label class="field">Opens
      <select (change)="open($any($event.target).value)">
        @if (!known()) { <option [value]="value()" selected>An older post, or something deleted</option> }
        @for (g of choices(); track g.group) {
          <optgroup [label]="g.group">
            @for (c of g.choices; track c.value) { <option [value]="c.value" [selected]="c.value === value()">{{ c.name }}</option> }
          </optgroup>
        }
        <option [value]="other" [selected]="value() === other">Another address…</option>
      </select>
    </label>
    @if (row().target; as target) {
      @if (target.kind === "url" && value() === other) {
        <pw-text-field label="Address" dir="ltr" hint="A full address like https://example.com, or tel: and a phone number."
          [value]="target.href" [problem]="problems().target ?? ''"
          (changed)="changed.emit({ ...row(), target: { kind: 'url', href: $event } })" />
      } @else if (problems().target) {
        <p class="error">{{ problems().target }}</p>
      }
    }
    <pw-text-field label="Words in the menu" [lang]="locale()" [dir]="dir(locale())" [max]="labelMax" [value]="row().label"
      [problem]="problems().label ?? ''" (changed)="changed.emit({ ...row(), label: $event })" />
  `,
})
export class MenuLink {
  readonly row = input.required<MenuRow>();
  readonly locale = input.required<Locale>();
  readonly site = input.required<Linkable>();
  readonly problems = input<LinkProblems>({});
  readonly changed = output<MenuRow>();
  protected readonly other = OTHER;
  protected readonly dir = dirOf;
  protected readonly labelMax = LABEL_MAX;
  protected readonly choices = computed(() => linkChoices(this.site(), this.locale()));
  protected readonly value = computed(() => choiceOf(this.row().target, this.locale()));
  protected readonly known = computed(
    () =>
      this.value() === OTHER || this.choices().some((g) => g.choices.some((c) => c.value === this.value())),
  );

  /** Opens something else; the words follow while nobody wrote their own. */
  protected open(value: string): void {
    const { label, target: before, under } = this.row();
    const target = targetOf(value, this.locale());
    const follows = !label.trim() || label === nameOf(this.site(), before, this.locale());
    this.changed.emit({ label: follows ? nameOf(this.site(), target, this.locale()) : label, target, under });
  }
}
