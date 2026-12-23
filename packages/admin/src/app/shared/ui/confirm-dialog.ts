import { DIALOG_DATA, DialogRef } from "@angular/cdk/dialog";
import { ChangeDetectionStrategy, Component, Injectable, inject } from "@angular/core";
import { firstValueFrom } from "rxjs";
import { Button } from "./button";
import { DialogFrame, UiDialog } from "./dialog";

export interface ConfirmOptions {
  title: string;
  message: string;
  confirmLabel?: string;
  /** Red confirm button for destructive actions. */
  danger?: boolean;
}

/** "Are you sure?" dialog. Use through `ConfirmService.ask()`. */
@Component({
  selector: "pw-confirm-dialog",
  imports: [DialogFrame, Button],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <pw-dialog [title]="data.title">
      <p class="text-fg-muted">{{ data.message }}</p>
      <ng-container footer>
        <button pwButton variant="secondary" (click)="ref.close(false)">Cancel</button>
        <button pwButton [variant]="data.danger ? 'danger' : 'primary'" (click)="ref.close(true)">
          {{ data.confirmLabel ?? "Confirm" }}
        </button>
      </ng-container>
    </pw-dialog>
  `,
})
export class ConfirmDialog {
  protected readonly data = inject<ConfirmOptions>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<boolean>>(DialogRef);
}

@Injectable({ providedIn: "root" })
export class ConfirmService {
  private readonly dialog = inject(UiDialog);

  /** Resolves `true` only when the user presses the confirm button. */
  async ask(options: ConfirmOptions): Promise<boolean> {
    const ref = this.dialog.open<boolean, ConfirmOptions>(ConfirmDialog, options);
    return (await firstValueFrom(ref.closed)) === true;
  }
}
