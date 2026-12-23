import { ChangeDetectionStrategy, Component, inject, signal } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { CreateRedirectInputSchema, type Redirect } from "@pagewell/schemas";
import { apiErrorMessage } from "../../core/api-client";
import { Running } from "../../shared/running";
import { Badge } from "../../shared/ui/badge";
import { Button } from "../../shared/ui/button";
import { Card } from "../../shared/ui/card";
import { ConfirmService } from "../../shared/ui/confirm-dialog";
import { EmptyState } from "../../shared/ui/empty-state";
import { Control, FormField } from "../../shared/ui/form-field";
import { PageHeader } from "../../shared/ui/page-header";
import { Table } from "../../shared/ui/table";
import { type Trace, traceRedirect } from "./redirect-trace";
import { RedirectsStore } from "./redirects.store";

@Component({
  selector: "pw-redirects-page",
  host: { class: "pw-kit block" },
  imports: [FormsModule, Badge, Button, Card, Control, EmptyState, FormField, PageHeader, Table],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <pw-page-header title="Redirects" description="Send old web addresses to their new place." />
    <div class="mb-6 grid gap-4 lg:grid-cols-2">
      <section pwPanel aria-labelledby="rd-add">
        <h2 id="rd-add" class="mb-3 font-semibold">{{ editing() ? "Change a redirect" : "Add a redirect" }}</h2>
        <form class="grid items-start gap-3 sm:grid-cols-2" (ngSubmit)="add()">
          <pw-form-field label="From" [error]="errors()['from']" [hint]="editing() ? 'The old address stays. To change it, delete this redirect and add a new one.' : undefined">
            <input pwInput dir="ltr" name="from" placeholder="/old-path" [(ngModel)]="from" [disabled]="!!editing()" />
          </pw-form-field>
          <pw-form-field label="To" [error]="errors()['to']">
            <input pwInput dir="ltr" name="to" placeholder="/new-path" [(ngModel)]="to" />
          </pw-form-field>
          <pw-form-field label="Type">
            <select pwSelect name="status" [(ngModel)]="status">
              <option [ngValue]="301">301 permanent</option>
              <option [ngValue]="302">302 temporary</option>
            </select>
          </pw-form-field>
          <div class="flex flex-wrap gap-2 sm:mt-6">
            <button pwButton type="submit" [busy]="running.is('save')">{{ editing() ? "Save" : "Add" }}</button>
            @if (editing()) { <button pwButton type="button" variant="secondary" (click)="cancelEdit()">Cancel</button> }
          </div>
        </form>
        @if (store.error() ?? failure(); as err) { <p role="alert" class="mt-2 text-danger">{{ err }}</p> }
      </section>
      <section pwPanel aria-labelledby="rd-test">
        <h2 id="rd-test" class="mb-3 font-semibold">Test a path</h2>
        <div class="flex flex-wrap items-end gap-2">
          <pw-form-field label="Path" class="min-w-0 flex-1">
            <input pwInput dir="ltr" name="probe" placeholder="/old-path" [(ngModel)]="probe" />
          </pw-form-field>
          <button pwButton variant="secondary" (click)="test()">Test</button>
        </div>
        <p class="mt-2 text-xs text-fg-muted">Uses the redirects loaded below.</p>
        @if (trace(); as t) {
          <p role="status" class="mt-3 rounded-lg bg-subtle p-3 text-sm">
            @if (t.hops.length === 0) { No redirect for this path. }
            @else {
              @for (h of t.hops; track h.from) { <span dir="ltr">{{ h.from }} → {{ h.to }} ({{ h.status }})</span><br /> }
              @if (t.problem === "loop") { <strong class="text-danger">Loop: this path never ends.</strong> }
              @else if (t.problem === "too-long") { <strong class="text-danger">Too many steps in a row.</strong> }
              @else { Ends at <span dir="ltr">{{ t.final }}</span>{{ t.hops.length > 1 ? " (a chain: shorten it)" : "" }}. }
            }
          </p>
        }
      </section>
    </div>
    @if (store.items().length === 0) {
      <pw-empty-state title="No redirects" icon="redirect" tint="orange" description="Add one when you move or rename a page." />
    } @else {
      <table pwTable cards>
        <thead><tr><th>From</th><th>To</th><th>Type</th><th><span class="sr-only">Actions</span></th></tr></thead>
        <tbody>
          @for (r of store.items(); track r.id) {
            <tr>
              <td dir="ltr" class="break-all font-medium">{{ r.from }}</td>
              <td data-label="To" dir="ltr" class="break-all">{{ r.to }}</td>
              <td data-label="Type"><pw-badge [tone]="r.status === 301 ? 'success' : 'warning'">{{ r.status }}</pw-badge></td>
              <td class="text-end max-sm:justify-end">
                <span class="inline-flex gap-2">
                  <button pwButton size="sm" variant="secondary" [attr.aria-label]="'Edit ' + r.from" (click)="edit(r)">Edit</button>
                  <button pwButton size="sm" variant="danger" [attr.aria-label]="'Delete ' + r.from" [busy]="running.is('remove:' + r.id)" (click)="remove(r.id, r.from)">Delete</button>
                </span>
              </td>
            </tr>
          }
        </tbody>
      </table>
      @if (store.nextCursor()) { <button pwButton variant="secondary" class="mt-4" (click)="store.load(true)">Load more</button> }
    }
  `,
})
export class RedirectsPage {
  protected readonly store = inject(RedirectsStore);
  private readonly confirm = inject(ConfirmService);
  protected from = "";
  protected to = "";
  protected status: 301 | 302 = 301;
  protected probe = "";
  protected readonly errors = signal<Record<string, string>>({});
  protected readonly failure = signal<string | null>(null);
  protected readonly trace = signal<Trace | null>(null);
  /** The redirect in the form (22.3); `null` = the form adds a new one. */
  protected readonly editing = signal<Redirect | null>(null);

  constructor() {
    void this.store.load();
  }

  protected readonly running = new Running();

  protected async add(): Promise<void> {
    const r = CreateRedirectInputSchema.safeParse({
      from: this.from.trim(),
      to: this.to.trim(),
      status: this.status,
    });
    if (!r.success) {
      this.errors.set(Object.fromEntries(r.error.issues.map((i) => [String(i.path[0] ?? "to"), i.message])));
      return;
    }
    this.errors.set({});
    this.failure.set(null);
    const old = this.editing();
    try {
      await this.running.run("save", async () => {
        if (old) await this.store.update(old.id, { to: r.data.to, status: r.data.status });
        else await this.store.create(r.data);
      });
      this.cancelEdit();
    } catch (err) {
      this.failure.set(
        apiErrorMessage(err, old ? "Could not save the redirect." : "Could not add the redirect."),
      );
    }
  }

  /** Puts a redirect into the form at the top. Only "To" and "Type" can change (the API keeps "From"). */
  protected edit(r: Redirect): void {
    this.editing.set(r);
    this.from = r.from;
    this.to = r.to;
    this.status = r.status;
    this.errors.set({});
    this.failure.set(null);
  }

  protected cancelEdit(): void {
    this.editing.set(null);
    this.from = this.to = "";
    this.status = 301;
  }

  protected test(): void {
    this.trace.set(traceRedirect(this.store.items(), this.probe.trim()));
  }

  protected async remove(id: string, from: string): Promise<void> {
    if (
      await this.confirm.ask({
        title: "Delete redirect",
        message: `Delete the redirect from ${from}? That address stops sending visitors on. This cannot be undone.`,
        confirmLabel: "Delete",
        danger: true,
      })
    ) {
      if (this.editing()?.id === id) this.cancelEdit();
      await this.running.run(`remove:${id}`, () => this.store.remove(id));
    }
  }
}
