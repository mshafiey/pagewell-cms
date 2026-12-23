import { ChangeDetectionStrategy, Component, input, output } from "@angular/core";

/** A row of round buttons, one pressed: which part of a list shows. */
@Component({
  selector: "pw-tabs",
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    div {
      margin-block-end: 1.25rem;
    }
    button {
      min-block-size: 2.5rem;
      border-color: transparent;
      border-radius: 99rem;
      color: var(--muted);
      box-shadow: var(--shadow-sm);
    }
    button[aria-pressed="true"] {
      background: var(--primary);
      color: var(--primary-fg);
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
