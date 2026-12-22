import { ChangeDetectionStrategy, Component, input, output } from "@angular/core";

/** A row of buttons, one pressed: which part of an inbox shows. */
@Component({
  selector: "pw-tabs",
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    div {
      margin-block-end: 1rem;
    }
    button[aria-pressed="true"] {
      font-weight: 700;
      border-width: 2px;
    }
    button[aria-pressed="false"] {
      font-weight: 400;
    }
  `,
  template: `
    <div class="row" role="group" [attr.aria-label]="label()">
      @for (tab of tabs(); track tab.id) {
        <button type="button" class="secondary" [attr.aria-pressed]="tab.id === shown()" (click)="chosen.emit(tab.id)">{{ tab.label }}</button>
      }
    </div>
  `,
})
export class Tabs<Id extends string> {
  readonly label = input.required<string>();
  readonly tabs = input.required<readonly { id: Id; label: string }[]>();
  readonly shown = input.required<Id>();
  readonly chosen = output<Id>();
}
