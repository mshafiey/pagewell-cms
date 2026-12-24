import { ChangeDetectionStrategy, Component, input, output } from "@angular/core";
import { Button } from "../shared/ui/button";

/** Recovery codes, shown once: the person must keep them before going on. */
@Component({
  selector: "pw-recovery-codes",
  imports: [Button],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    ol {
      font-family: ui-monospace, monospace;
      padding-inline-start: 2.2rem;
      list-style: decimal;
      margin-block: 1rem;
    }
  `,
  template: `
    <p>Keep these recovery codes somewhere safe. Each one works once, if you lose your password.
      They are shown only now.</p>
    <ol aria-label="Recovery codes">
      @for (code of codes(); track code) { <li>{{ code }}</li> }
    </ol>
    <button pwButton type="button" (click)="done.emit()">I saved them, continue</button>
  `,
})
export class RecoveryCodes {
  readonly codes = input.required<string[]>();
  readonly done = output();
}
