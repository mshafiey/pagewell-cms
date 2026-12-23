import { ChangeDetectionStrategy, Component, inject, signal } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { shortDate } from "../../shared/short-date";
import { Badge } from "../../shared/ui/badge";
import { Button } from "../../shared/ui/button";
import { Card } from "../../shared/ui/card";
import { Checkbox } from "../../shared/ui/checkbox";
import { EmptyState } from "../../shared/ui/empty-state";
import { Control, FormField } from "../../shared/ui/form-field";
import { PageHeader } from "../../shared/ui/page-header";
import { Table } from "../../shared/ui/table";
import { activityWords } from "./activity";
import { type AuditFilters, AuditStore } from "./audit.store";

@Component({
  selector: "pw-audit-page",
  host: { class: "pw-kit block" },
  imports: [FormsModule, Badge, Button, Card, Checkbox, Control, EmptyState, FormField, PageHeader, Table],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <pw-page-header title="Activity log" description="Who changed what, and when. AI changes are marked." />
    <section pwPanel class="mb-6" aria-labelledby="au-filter">
      <h2 id="au-filter" class="mb-3 font-semibold">Filter</h2>
      <form class="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_1fr_auto_auto]" (ngSubmit)="apply()">
        <pw-form-field label="Actor ID">
          <input pwInput dir="ltr" name="actorId" [(ngModel)]="actorId" />
        </pw-form-field>
        <pw-form-field label="Action">
          <input pwInput dir="ltr" name="action" placeholder="post.update" [(ngModel)]="action" />
        </pw-form-field>
        <pw-form-field label="From">
          <input pwInput dir="ltr" type="date" name="from" [(ngModel)]="from" />
        </pw-form-field>
        <pw-form-field label="To">
          <input pwInput dir="ltr" type="date" name="to" [(ngModel)]="to" />
        </pw-form-field>
        <pw-checkbox class="pb-2" [(checked)]="viaAi">Via AI</pw-checkbox>
        <button pwButton type="submit">Filter</button>
      </form>
    </section>
    @if (store.error()) { <p role="alert" class="mb-2 text-danger">{{ store.error() }}</p> }
    @if (store.items().length === 0) {
      <pw-empty-state title="No entries" icon="clock" tint="grey" [description]="store.nextCursor() ? 'None in this batch. Load more to keep looking.' : 'Nothing matches these filters.'" />
    } @else {
      <table pwTable cards>
        <thead><tr><th>What happened</th><th>Time</th><th>Actor</th><th>Target</th><th>Via AI</th></tr></thead>
        <tbody>
          @for (e of store.items(); track e.id) {
            <tr>
              <td class="font-medium">{{ words(e.action) }}</td>
              <td data-label="Time" class="whitespace-nowrap tabular-nums text-fg-muted">{{ date(e.createdAt) }}</td>
              <td data-label="Actor"><span class="break-all">{{ e.actorType }}@if (e.actorId) { <span dir="ltr"> {{ e.actorId }}</span> }</span></td>
              <td data-label="Target" dir="ltr" class="break-all">{{ e.targetType ?? "" }} {{ e.targetId ?? "" }}</td>
              <td data-label="Via AI">
                @if (e.viaAi) { <pw-badge tone="info">Yes</pw-badge> } @else { <span class="text-fg-faint">No</span> }
              </td>
            </tr>
          }
        </tbody>
      </table>
    }
    @if (store.nextCursor()) { <button pwButton variant="secondary" class="mt-4" (click)="more()">Load more</button> }
  `,
})
export class AuditPage {
  protected readonly store = inject(AuditStore);
  protected readonly date = shortDate;
  protected readonly words = (action: string): string => activityWords(action).text;
  protected actorId = "";
  protected action = "";
  protected from = "";
  protected to = "";
  protected viaAi = false;
  private readonly filters = signal<AuditFilters>({});

  constructor() {
    void this.store.load({});
  }

  protected apply(): void {
    const f: AuditFilters = {
      actorId: this.actorId.trim() || undefined,
      action: this.action.trim() || undefined,
      from: this.from ? `${this.from}T00:00:00.000Z` : undefined,
      to: this.to ? `${this.to}T23:59:59.999Z` : undefined,
      viaAi: this.viaAi || undefined,
    };
    this.filters.set(f);
    void this.store.load(f);
  }

  protected more(): void {
    void this.store.load(this.filters(), true);
  }
}
