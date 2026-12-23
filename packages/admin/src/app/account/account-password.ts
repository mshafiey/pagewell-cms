import { ChangeDetectionStrategy, Component, inject, output, signal } from "@angular/core";
import { Api, problemOf } from "../core/api";
import { Attempt } from "../core/attempt";
import { TextField } from "../forms/text-field";
import { changePassword } from "./account.api";

/** A new password with the old one as proof. The server then ends the person's other sessions. */
@Component({
  selector: "pw-account-password",
  imports: [TextField],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: block;
    }
  `,
  template: `
    <form class="card stack" (submit)="$event.preventDefault(); save()">
      <h2>Password</h2>
      <p class="muted">A new password signs you out on your other devices and disconnects your AI apps.</p>
      <pw-text-field label="Your password now" type="password" autocomplete="current-password" [value]="current()"
        [problem]="currentProblem()" (changed)="current.set($event)" />
      <pw-text-field label="New password" type="password" autocomplete="new-password" hint="Use at least 12 characters."
        [value]="next()" [problem]="nextProblem()" (changed)="next.set($event)" />
      <div><button type="submit" [disabled]="attempt.busy() || !current() || !next()">Change the password</button></div>
      @if (saved()) { <p role="status" class="ok">Your password is changed.</p> }
      @if (attempt.error()) { <p role="alert" class="error">{{ attempt.error() }}</p> }
    </form>
  `,
})
export class AccountPassword {
  private readonly api = inject(Api);
  readonly changed = output();
  protected readonly current = signal("");
  protected readonly next = signal("");
  protected readonly currentProblem = signal("");
  protected readonly nextProblem = signal("");
  protected readonly saved = signal(false);
  protected readonly attempt = new Attempt();

  protected async save(): Promise<void> {
    this.saved.set(false);
    this.mark(null);
    const change = () => changePassword(this.api, this.current(), this.next());
    if (
      !(await this.attempt.run(change, "Could not change the password. Try again.", (err) => this.mark(err)))
    )
      return;
    this.current.set("");
    this.next.set("");
    this.saved.set(true);
    this.changed.emit();
  }

  /** The server calls the new one `newPassword`, or `password` when it is the person's own name. */
  private mark(err: unknown): void {
    this.currentProblem.set(problemOf(err, "currentPassword"));
    this.nextProblem.set(problemOf(err, "newPassword") || problemOf(err, "password"));
    if (this.currentProblem() || this.nextProblem()) this.attempt.error.set("");
  }
}
