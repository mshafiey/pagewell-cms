import { ChangeDetectionStrategy, Component, computed, inject, input, output } from "@angular/core";
import type { SiteDraftPart } from "@pagewell/schemas";
import { Api } from "../core/api";
import { applyPreview, newestStep, type SiteDraft } from "../pages/pages.api";
import { nextRedo, pageOf, partLabel, stepLabel } from "./site-parts";
import { keepMine, type PreviewChange, redoStep, throwAway, undoStep } from "./website.api";

const STATE = { new: "New", changed: "Changed", removed: "Removed" };

/** What waits in the preview: take a change back, throw it away, or make them all live. */
@Component({
  selector: "pw-site-changes",
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    section {
      margin-block-end: 1.5rem;
    }
    h2 {
      font-size: 1.1rem;
      margin-block: 0;
    }
    ul {
      list-style: none;
      padding-inline-start: 0;
    }
    li {
      padding-block: 0.5rem;
      border-block-end: 1px solid var(--border);
    }
    .state {
      margin-inline-start: 0.5rem;
    }
  `,
  template: `
    <section class="card stack" aria-labelledby="changes-title">
      <h2 id="changes-title">What changed</h2>
      <ul>
        @for (part of draft().parts; track part.key) {
          <li [attr.aria-label]="label(part)">
            <span dir="auto">{{ label(part) }}</span> <span class="muted state">{{ state[part.state] }}</span>
            @if (part.liveChanged) {
              <p class="error">Somebody changed this on the live website after your change began. Keep your change, or throw it away.</p>
            }
            <div class="row">
              @if (pageOf(part); as id) {
                <button type="button" class="secondary" (click)="show.emit(id)">Show</button>
              }
              @if (part.liveChanged && draft().canApply) {
                <button type="button" class="secondary" [disabled]="busy()" (click)="keep(part.key)">Keep my change</button>
              }
              <button type="button" class="secondary" [disabled]="busy()" (click)="drop(part.key)">Throw away</button>
            </div>
          </li>
        } @empty {
          <li class="muted">Nothing. The preview shows your live website.</li>
        }
      </ul>
      <div class="row">
        @if (undoable(); as step) {
          <button type="button" class="secondary" [disabled]="busy()" (click)="undo(step.id)">Undo</button>
        }
        @if (redoable(); as step) {
          <button type="button" class="secondary" [disabled]="busy()" (click)="redo(step.id)">Redo</button>
        }
        @if (draft().parts.length > 1) {
          <button type="button" class="secondary" [disabled]="busy()" (click)="drop()">Throw away all</button>
        }
        @if (draft().parts.length && draft().canApply && undoable(); as step) {
          <button type="button" [disabled]="busy()" (click)="apply(step.id)">Apply</button>
        }
      </div>
      @if (undoable(); as step) { <p class="muted">Last change: <span dir="auto">{{ stepLabel(step) }}</span></p> }
      @if (draft().parts.length && !draft().canApply) { <p class="muted">An owner or admin applies the changes.</p> }
    </section>
  `,
})
export class SiteChanges {
  private readonly api = inject(Api);
  readonly draft = input.required<SiteDraft>();
  /** The language the page names are shown in. */
  readonly locale = input.required<string>();
  readonly busy = input.required<boolean>();
  readonly changed = output<PreviewChange>();
  /** The id of a page to show in the preview. */
  readonly show = output<string>();
  protected readonly state = STATE;
  protected readonly undoable = computed(() => newestStep(this.draft()));
  protected readonly redoable = computed(() => nextRedo(this.draft().steps));
  protected readonly label = (part: SiteDraftPart) => partLabel(part, this.locale());
  protected readonly pageOf = pageOf;
  protected readonly stepLabel = stepLabel;

  protected undo(step: string): void {
    this.send(() => undoStep(this.api, step), "Taken back.", "Could not undo.");
  }

  protected redo(step: string): void {
    this.send(() => redoStep(this.api, step), "Done again.", "Could not redo.");
  }

  protected drop(key?: string): void {
    this.send(
      () => throwAway(this.api, key),
      "Thrown away. Undo brings it back.",
      "Could not throw it away.",
    );
  }

  protected keep(key: string): void {
    this.send(() => keepMine(this.api, key), "Your change is kept.", "Could not keep the change.");
  }

  protected apply(step: string): void {
    this.send(() => applyPreview(this.api, step), "The changes are live.", "Could not apply the changes.");
  }

  private send(call: PreviewChange["call"], done: string, failure: string): void {
    this.changed.emit({ call, done, failure });
  }
}
