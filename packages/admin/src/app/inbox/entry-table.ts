import { ChangeDetectionStrategy, Component, input, output } from "@angular/core";

/** One entry in the list of an inbox. */
export type EntryLine = { id: string; title: string; createdAt: string };

/** The entries of an inbox: what each is and the day it came; one opens. */
@Component({
  selector: "pw-entry-table",
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    table {
      inline-size: 100%;
      border-collapse: collapse;
    }
    th,
    td {
      text-align: start;
      padding-block: 0.5rem;
      padding-inline-end: 1rem;
      border-block-end: 1px solid var(--border);
    }
    td:last-child {
      white-space: nowrap;
    }
    button {
      padding: 0;
      border: 0;
      background: none;
      color: var(--primary);
      font-weight: 400;
      text-align: start;
      text-decoration: underline;
      overflow-wrap: anywhere;
    }
  `,
  template: `
    <table class="card">
      <thead><tr><th>{{ heading() }}</th><th>Received</th></tr></thead>
      <tbody>
        @for (line of lines(); track line.id) {
          <tr>
            <td><button type="button" dir="auto" (click)="opened.emit(line.id)">{{ line.title }}</button></td>
            <td>{{ line.createdAt.slice(0, 10) }}</td>
          </tr>
        }
      </tbody>
    </table>
  `,
})
export class EntryTable {
  readonly heading = input("Entry");
  readonly lines = input.required<readonly EntryLine[]>();
  readonly opened = output<string>();
}
