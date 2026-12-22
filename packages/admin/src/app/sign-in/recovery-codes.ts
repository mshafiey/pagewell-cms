import { ChangeDetectionStrategy, Component, input, output } from "@angular/core";

/** Recovery codes, shown once: the person must keep them before going on. */
@Component({
  selector: "pw-recovery-codes",
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    ol {
      font-family: ui-monospace, monospace;
      padding-inline-start: 2.2rem;
    }
  `,
  template: `
    <p>Keep these recovery codes somewhere safe. Each one works once, if you lose your password.
      They are shown only now.</p>
    <ol aria-label="Recovery codes">
      @for (code of codes(); track code) { <li>{{ code }}</li> }
    </ol>
    <button type="button" (click)="done.emit()">I saved them, continue</button>
  `,
})
export class RecoveryCodes {
  readonly codes = input.required<string[]>();
  readonly done = output();
}
