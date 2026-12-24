import { ChangeDetectionStrategy, Component, inject, output, signal } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { Api, problemOf } from "../core/api";
import { Attempt } from "../core/attempt";
import { Button } from "../shared/ui/button";
import { Control, FormField } from "../shared/ui/form-field";
import { changePassword } from "./account.api";

/** A new password with the old one as proof. The server then ends the person's other sessions. */
@Component({
  selector: "pw-change-password",
  imports: [FormsModule, Button, Control, FormField],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2 class="mb-3 flex items-center gap-2 font-semibold">Password</h2>
    <form class="space-y-3" (ngSubmit)="submit()">
      <pw-form-field label="Current password" [error]="currentProblem()">
        <input pwInput name="current" type="password" autocomplete="current-password" [ngModel]="current()" (ngModelChange)="current.set($event)" />
      </pw-form-field>
      <pw-form-field label="New password" hint="At least 12 characters." [error]="nextProblem()">
        <input pwInput name="next" type="password" autocomplete="new-password" [ngModel]="next()" (ngModelChange)="next.set($event)" />
      </pw-form-field>
      <button pwButton type="submit" [disabled]="!current() || next().length < 12" [busy]="attempt.busy()">Change password</button>
      @if (done()) { <p role="status" class="text-sm text-success-soft-fg">Password changed. You are signed out on your other devices, and your AI apps are disconnected.</p> }
      @if (attempt.error()) { <p role="alert" class="text-sm text-danger">{{ attempt.error() }}</p> }
    </form>
  `,
})
export class ChangePassword {
  private readonly api = inject(Api);
  readonly changed = output();
  protected readonly current = signal("");
  protected readonly next = signal("");
  protected readonly currentProblem = signal("");
  protected readonly nextProblem = signal("");
  protected readonly done = signal(false);
  protected readonly attempt = new Attempt();

  protected async submit(): Promise<void> {
    this.done.set(false);
    this.mark(null);
    const change = () => changePassword(this.api, this.current(), this.next());
    if (!(await this.attempt.run(change, "Could not change the password.", (err) => this.mark(err)))) return;
    this.current.set("");
    this.next.set("");
    this.done.set(true);
    this.changed.emit();
  }

  /** The server calls the new one `newPassword`, or `password` when it is the person's own name. */
  private mark(err: unknown): void {
    this.currentProblem.set(problemOf(err, "currentPassword"));
    this.nextProblem.set(problemOf(err, "newPassword") || problemOf(err, "password"));
    if (this.currentProblem() || this.nextProblem()) this.attempt.error.set("");
  }
}
