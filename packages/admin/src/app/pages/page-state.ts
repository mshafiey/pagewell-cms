import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from "@angular/core";
import { Router } from "@angular/router";
import type { Page } from "@pagewell/schemas";
import { moveContent, trashContent } from "../content/content.api";
import { type Move, mayScheduleOrTrash, movesFor } from "../content/content-moves";
import { Api, errorMessage } from "../core/api";
import { Auth } from "../core/auth";
import { mayPublish } from "../core/roles";
import { STATUS_LABEL } from "../core/status";

/** The state of a page, and for publishers the buttons that move it: publish, take offline, the trash. */
@Component({
  selector: "pw-page-state",
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    section {
      margin-block: 1.5rem;
    }
    h2 {
      font-size: 1.1rem;
      margin-block: 0;
    }
  `,
  template: `
    <section class="card stack" aria-labelledby="page-state">
      <h2 id="page-state">State: {{ status[page().status] }}</h2>
      @if (mayMove) {
        @if (page().isHome) { <p class="muted">This is the home page. Choose another home page before you take it offline.</p> }
        <div class="row">
          @for (move of moves(); track move.label) {
            <button type="button" class="secondary" [disabled]="busy() || waiting() || page().isHome" (click)="go(move)">{{ move.label }}</button>
          }
          @if (mayTrash()) {
            <button type="button" class="secondary" [disabled]="busy()" (click)="trash()">Move to trash</button>
          }
        </div>
      }
      @if (error()) { <p role="alert" class="error">{{ error() }}</p> }
    </section>
  `,
})
export class PageState {
  private readonly api = inject(Api);
  private readonly router = inject(Router);
  private readonly role = inject(Auth).user()?.role;
  readonly page = input.required<Page>();
  /** Changes of this page are not live yet: it stays online until they are, or are thrown away. */
  readonly waiting = input(false);
  /** Words on the screen that are not saved: another state would lose them. */
  readonly unsaved = input(false);
  /** The page has another state now: what to tell the person. */
  readonly moved = output<string>();
  protected readonly status = STATUS_LABEL;
  protected readonly mayMove = mayPublish(this.role);
  protected readonly moves = computed(() => movesFor(this.page().status, this.role));
  protected readonly mayTrash = computed(() => mayScheduleOrTrash(this.page().status, this.role));
  protected readonly busy = signal(false);
  protected readonly error = signal("");

  protected async go(move: Move): Promise<void> {
    if (this.unsaved() && !confirm("Your unsaved words on this screen will be lost. Go on?")) return;
    await this.run(async () => {
      await moveContent(this.api, "pages", this.page(), move);
      this.moved.emit(move.done);
    }, "Could not change the state of the page.");
  }

  protected trash(): Promise<void> {
    return this.run(async () => {
      await trashContent(this.api, "pages", this.page().id);
      await this.router.navigateByUrl("/pages/trash");
    }, "Could not move the page to the trash.");
  }

  private async run(action: () => Promise<void>, failure: string): Promise<void> {
    this.busy.set(true);
    this.error.set("");
    try {
      await action();
    } catch (err) {
      this.error.set(errorMessage(err, failure));
    } finally {
      this.busy.set(false);
    }
  }
}
