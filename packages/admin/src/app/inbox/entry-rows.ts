import { ChangeDetectionStrategy, Component, input } from "@angular/core";
import type { EntryRow } from "../apps/inbox-view";

/** What a visitor sent, field by field, as plain text: only an email address or phone number is a link. */
@Component({
  selector: "pw-entry-rows",
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    dt {
      font-weight: 700;
    }
    dd {
      margin-inline-start: 0;
      margin-block-end: 0.75rem;
      white-space: pre-line;
      overflow-wrap: anywhere;
    }
  `,
  template: `
    <dl>
      @for (row of rows(); track row.label) {
        <dt>{{ row.label }}</dt>
        <dd dir="auto">
          @if (row.href) {
            <a [href]="row.href">{{ row.value }}</a>
          } @else {
            {{ row.value }}
          }
        </dd>
      }
    </dl>
  `,
})
export class EntryRows {
  readonly rows = input.required<readonly EntryRow[]>();
}
