import { ChangeDetectionStrategy, Component, computed, inject, signal } from "@angular/core";
import { RouterLink } from "@angular/router";
import type { Redirect } from "@pagewell/schemas";
import { Api, problemOf } from "../core/api";
import { Attempt } from "../core/attempt";
import { type HoldsWork, leaveWork } from "../core/unsaved.guard";
import { TextField } from "../forms/text-field";
import { oldPath } from "./old-address";
import { changeRedirect, createRedirect, deleteRedirect, listRedirects } from "./redirects.api";

const NOT_OLD = "Write an address of this website, like /en/old-page/, without a question mark.";
const NOT_NEW = "Write an address on this website that starts with /, like /en/new-page/.";

/** Old addresses and where a visitor of each is sent now. A change is live at once. */
@Component({
  selector: "pw-redirects",
  imports: [RouterLink, TextField],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { "(window:beforeunload)": "unsaved() && $event.preventDefault()" },
  styles: `
    bdi {
      overflow-wrap: anywhere;
    }
  `,
  template: `
    <p><a routerLink="/settings">← Settings</a></p>
    <h1>Old addresses</h1>
    <p class="muted">When a page moved or is gone, send visitors of its old address to another page, so old links and search
      results keep working. While a page is live at an address, visitors see that page.</p>
    @if (notice()) { <p role="status" class="ok">{{ notice() }}</p> }
    <form class="card stack" (submit)="$event.preventDefault(); save()">
      <h2>{{ changing() ? "Send it somewhere else" : "Send an old address to a new one" }}</h2>
      @if (changing(); as old) {
        <p>Old address: <bdi dir="ltr">{{ old.from }}</bdi></p>
      } @else {
        <pw-text-field label="Old address" dir="ltr" [value]="from()" [problem]="fromProblem()" (changed)="from.set($event)" />
      }
      <pw-text-field label="New address" dir="ltr" [value]="to()" [problem]="toProblem()" (changed)="to.set($event)" />
      <div class="row">
        <button type="submit" [disabled]="attempt.busy()">Save</button>
        @if (changing()) { <button type="button" class="secondary" (click)="change(null)">Cancel</button> }
      </div>
      @if (attempt.error()) { <p role="alert" class="error">{{ attempt.error() }}</p> }
    </form>
    @if (redirects(); as all) {
      <ul class="card list">
        @for (r of all; track r.id) {
          <li class="stack" [attr.aria-label]="r.from">
            <div class="row"><bdi dir="ltr">{{ r.from }}</bdi> <span class="muted">now opens</span> <bdi dir="ltr">{{ r.to }}</bdi></div>
            @if (deleting() === r.id) {
              <p>Visitors of the old address then read that the page is not found.</p>
              <div class="row">
                <button type="button" [disabled]="attempt.busy()" (click)="remove(r)">Yes, remove it</button>
                <button type="button" class="secondary" (click)="deleting.set('')">Cancel</button>
              </div>
            } @else {
              <div class="row">
                <button type="button" class="secondary" [attr.aria-label]="'Change ' + r.from" (click)="change(r)">Change</button>
                <button type="button" class="secondary" [attr.aria-label]="'Remove ' + r.from" (click)="deleting.set(r.id)">Remove</button>
              </div>
            }
          </li>
        } @empty {
          <li class="muted">No old addresses yet.</li>
        }
      </ul>
      @if (next()) { <button type="button" class="secondary" [disabled]="attempt.busy()" (click)="more()">Show more</button> }
    } @else if (!attempt.error()) {
      <p class="muted">Loading…</p>
    }
  `,
})
export class Redirects implements HoldsWork {
  private readonly api = inject(Api);
  protected readonly redirects = signal<Redirect[] | null>(null);
  protected readonly next = signal<string | null>(null);
  /** The stored one in the form; null = a new one. */
  protected readonly changing = signal<Redirect | null>(null);
  protected readonly from = signal("");
  protected readonly to = signal("");
  protected readonly fromProblem = signal("");
  protected readonly toProblem = signal("");
  protected readonly deleting = signal("");
  protected readonly attempt = new Attempt();
  protected readonly notice = signal("");
  readonly unsaved = computed(() => this.from() !== "" || this.to() !== (this.changing()?.to ?? ""));

  constructor() {
    void this.more();
  }

  /** Puts a stored one in the form, or empties it; unsaved words there are asked about first. */
  protected change(redirect: Redirect | null): void {
    if (leaveWork(this)) this.fill(redirect);
  }

  protected more(): Promise<void> {
    return this.run(async () => {
      const { items, nextCursor } = await listRedirects(this.api, this.next());
      this.redirects.update((all) => [...(all ?? []), ...items]);
      this.next.set(nextCursor);
    }, "Could not load the old addresses. Reload the page.");
  }

  protected async save(): Promise<void> {
    const old = this.changing();
    const from = old?.from ?? oldPath(this.from());
    const to = this.to().trim();
    this.fromProblem.set(from ? "" : NOT_OLD);
    this.toProblem.set(/^\/(?!\/)/.test(to) ? "" : NOT_NEW);
    if (!from || this.toProblem()) return;
    await this.run(async () => {
      const saved = old
        ? await changeRedirect(this.api, old.id, to)
        : await createRedirect(this.api, { from, to, status: 301 });
      this.redirects.update((all) => [saved, ...(all ?? []).filter((r) => r.id !== saved.id)]);
      this.fill(null);
      this.notice.set("Saved. The old address works now.");
    }, "Could not save. Try again.");
  }

  protected remove({ id }: Redirect): Promise<void> {
    return this.run(async () => {
      await deleteRedirect(this.api, id);
      this.redirects.update((all) => (all ?? []).filter((r) => r.id !== id));
      if (this.changing()?.id === id) this.fill(null);
      this.notice.set("The old address is removed.");
    }, "Could not remove it. Try again.");
  }

  private fill(redirect: Redirect | null): void {
    this.changing.set(redirect);
    this.from.set("");
    this.to.set(redirect?.to ?? "");
    this.fromProblem.set("");
    this.toProblem.set("");
    this.attempt.error.set("");
  }

  private async run(action: () => Promise<void>, failure: string): Promise<void> {
    this.notice.set("");
    await this.attempt.run(action, failure, (err) => {
      this.fromProblem.set(problemOf(err, "from"));
      this.toProblem.set(problemOf(err, "to"));
      const isMarked = this.fromProblem() || this.toProblem();
      if (isMarked) this.attempt.error.set("Not saved. Correct the marked field.");
    });
    this.deleting.set("");
  }
}
