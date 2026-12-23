import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from "@angular/core";
import type { ApprovalItem } from "@pagewell/schemas";
import { Api, errorMessage } from "../core/api";
import { localeName } from "../core/locale-name";
import { type Changes, readChanges } from "./changes";

/** What one waiting item changes, before and after. `version` is set once the person can read it. */
@Component({
  selector: "pw-approval-changes",
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    h3,
    h4 {
      font-size: 1rem;
      margin-block: 0.4rem 0;
    }
    del,
    ins {
      display: block;
      overflow-wrap: anywhere;
      text-decoration: none;
    }
    del::before {
      content: "Before: ";
    }
    ins::before {
      content: "After: ";
    }
    del {
      opacity: 0.7;
    }
  `,
  template: `
    <div aria-live="polite">
    @if (changes(); as all) {
      @if (all.changedAt) { <p>This was changed after it was sent for approval.</p> }
      @for (language of all.languages; track language.locale) {
        @if (language.changes.length) {
          <h3>{{ name(language.locale) }}</h3>
          <div dir="auto">
            @for (change of language.changes; track $index) {
              <h4 dir="ltr">{{ change.label }}</h4>
              @if (change.before.length) {
                <del>@for (line of change.before; track $index) { <div dir="auto">{{ line }}</div> }</del>
              }
              @if (change.after.length) {
                <ins>@for (line of change.after; track $index) { <div dir="auto">{{ line }}</div> }</ins>
              }
              @if (change.kind === "removed") { <p dir="ltr">Removed.</p> }
              @if (change.kind === "new" && !change.after.length) { <p dir="ltr">New.</p> }
            }
          </div>
        }
      }
      @if (!all.languages.length && !all.other.length) { <p>Nothing differs from the live version.</p> }
      @if (all.other.length) { <p>Also changed: {{ all.other.join(", ") }}</p> }
      @if (all.old) { <p>The live version was changed since. This cannot be approved, only sent back.</p> }
    }
    </div>
    @if (!changes()) {
      <button type="button" class="secondary" [disabled]="busy()" (click)="load()">See what changes</button>
    }
    @if (error()) { <p role="alert" class="error">{{ error() }}</p> }
  `,
})
export class ApprovalChanges {
  private readonly api = inject(Api);
  readonly item = input.required<ApprovalItem>();
  protected readonly changes = signal<Changes | null>(null);
  /** The version on the screen; null while nothing is shown, or when it cannot be approved. */
  readonly version = computed(() => {
    const shown = this.changes();
    return shown && !shown.old ? shown.updatedAt : null;
  });
  protected readonly name = (locale: string) => localeName(locale);
  protected readonly busy = signal(false);
  protected readonly error = signal("");

  protected async load(): Promise<void> {
    this.busy.set(true);
    this.error.set("");
    try {
      this.changes.set(await readChanges(this.api, this.item()));
    } catch (err) {
      this.error.set(errorMessage(err, "Could not load what changes."));
    } finally {
      this.busy.set(false);
    }
  }
}
