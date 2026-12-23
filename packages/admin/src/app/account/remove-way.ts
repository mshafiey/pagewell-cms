import { ChangeDetectionStrategy, Component, input, output, signal } from "@angular/core";
import { problemOf } from "../core/api";
import { Attempt } from "../core/attempt";
import { TextField } from "../forms/text-field";

/** Asks before a way to sign in is removed, with the password as proof when the person has one. */
@Component({
  selector: "pw-remove-way",
  imports: [TextField],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <form class="stack" (submit)="$event.preventDefault(); submit()">
      <p>{{ question() }} You are then signed out on your other devices.</p>
      @if (hasPassword()) {
        <pw-text-field label="Your password" type="password" autocomplete="current-password" [value]="password()"
          [problem]="problem()" (changed)="password.set($event)" />
      }
      <div class="row">
        <button type="submit" [disabled]="attempt.busy() || (hasPassword() && !password())">Yes, remove it</button>
        <button type="button" class="secondary" (click)="closed.emit(false)">Cancel</button>
      </div>
      @if (attempt.error()) { <p role="alert" class="error">{{ attempt.error() }}</p> }
    </form>
  `,
})
export class RemoveWay {
  readonly question = input.required<string>();
  readonly hasPassword = input.required<boolean>();
  /** Removes it on the server; gets the typed password. */
  readonly remove = input.required<(password: string) => Promise<void>>();
  /** True when it was removed, false when the person changed their mind. */
  readonly closed = output<boolean>();
  protected readonly password = signal("");
  protected readonly problem = signal("");
  protected readonly attempt = new Attempt();

  protected async submit(): Promise<void> {
    this.problem.set("");
    const removed = await this.attempt.run(
      () => this.remove()(this.password()),
      "Could not remove it. Try again.",
      (err) => {
        this.problem.set(problemOf(err, "currentPassword"));
        if (this.problem()) this.attempt.error.set("");
      },
    );
    if (removed) this.closed.emit(true);
  }
}
