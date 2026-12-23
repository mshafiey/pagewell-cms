import { Injectable, inject, signal } from "@angular/core";
import { apiErrorMessage } from "../../core/api-client";
import { THROWN } from "../../shared/apply-dialog";
import { Running } from "../../shared/running";
import { SiteDraftStore } from "../../shared/site-draft.store";
import { ToastService } from "../../shared/ui/toast";
import { ListsStore } from "../lists/lists.store";
import { EditStore } from "./edit.store";
import { PartEditStore } from "./part-edit.store";

const FAILED = "That did not work. Try again.";
const NOT_SAVED = "Your last words are not saved yet, so nothing else was done. Look at them first.";

/** The steps of "Edit my website" as a whole: undo, redo, apply, throw away and go back. Provided by the editor. */
@Injectable()
export class EditSteps {
  private readonly draft = inject(SiteDraftStore);
  private readonly store = inject(EditStore);
  private readonly partEdit = inject(PartEditStore);
  private readonly lists = inject(ListsStore);
  private readonly toast = inject(ToastService);
  readonly running = new Running();
  readonly failure = signal<string | null>(null);

  /** `anyway`: throwing everything away does not need the last words. */
  private async work(key: string, run: () => Promise<void>, anyway = false): Promise<boolean> {
    this.failure.set(null);
    return this.running.run(key, async () => {
      if (!(await this.partEdit.flush()) && !anyway) {
        this.failure.set(NOT_SAVED);
        return false;
      }
      const problem = await run().then(
        () => null,
        (err: unknown) => apiErrorMessage(err, FAILED),
      );
      // Undo, redo, throw away and apply can add or take away lists: "Your website" shows them.
      const lists = this.lists.load().catch(() => undefined);
      await Promise.all([this.store.refresh(), this.partEdit.reload(), lists]);
      this.failure.set(problem);
      return problem === null;
    });
  }

  async undo(): Promise<void> {
    const step = this.draft.last();
    if (!step || this.running.is()) return;
    await this.work("undo", () => this.draft.undo(step.id));
    await this.store.loadPages().catch(() => undefined);
  }

  async redo(): Promise<void> {
    const step = this.draft.next();
    if (!step || this.running.is()) return;
    await this.work("redo", () => this.draft.redo(step.id));
    await this.store.loadPages().catch(() => undefined);
  }

  async apply(): Promise<void> {
    const choice = await this.draft.askToApply();
    if (choice === "throw") await this.throwAway();
    else if (choice && (await this.work("apply", () => this.draft.apply(choice.apply)))) {
      this.toast.show("Your changes are on the website now.", "success");
    }
  }

  /** Everything, or one part (`theme`, 32.9a). */
  async throwAway(key?: string): Promise<void> {
    if (await this.work("apply", () => this.draft.throwAway(key), true)) this.toast.show(THROWN);
    await this.store.loadPages().catch(() => undefined);
  }

  /** The website before an Apply comes back into the preview; Apply puts it live (32.9a). */
  async goBack(applied: string): Promise<boolean> {
    if (this.running.is()) return false;
    const done = await this.work("apply", () => this.draft.goBack(applied));
    await this.store.loadPages().catch(() => undefined);
    return done;
  }
}
