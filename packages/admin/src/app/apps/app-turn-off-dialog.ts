import { DIALOG_DATA, DialogRef } from "@angular/cdk/dialog";
import { ChangeDetectionStrategy, Component, inject } from "@angular/core";
import { Button } from "../shared/ui/button";
import { DialogFrame } from "../shared/ui/dialog";

export interface TurnOffData {
  name: string;
  /** What the app adds, in its own words (`about.adds`). */
  adds: string;
}

/** The question before an app goes off: what disappears, and that nothing is deleted. */
@Component({
  selector: "pw-app-turn-off-dialog",
  imports: [DialogFrame, Button],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <pw-dialog [title]="'Turn ' + data.name + ' off?'">
      <p class="mb-3 text-fg-muted">This disappears right away: {{ data.adds }}</p>
      <p class="rounded-lg bg-muted p-3 text-sm">
        <b>Nothing is deleted.</b> Turn it on again and everything comes back as it was.
      </p>
      <ng-container footer>
        <button pwButton variant="secondary" (click)="ref.close(false)">Keep it on</button>
        <button pwButton variant="danger" (click)="ref.close(true)">Turn off</button>
      </ng-container>
    </pw-dialog>
  `,
})
export class AppTurnOffDialog {
  protected readonly data = inject<TurnOffData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<boolean>>(DialogRef);
}
