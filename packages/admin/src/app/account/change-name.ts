import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
} from "@angular/core";
import { FormsModule } from "@angular/forms";
import { Api } from "../core/api";
import { Attempt } from "../core/attempt";
import { Auth } from "../core/auth";
import { Button } from "../shared/ui/button";
import { Control, FormField } from "../shared/ui/form-field";
import { rename } from "./account.api";

/** "My name": the name shown on this person's posts, one value for every language. */
@Component({
  selector: "pw-change-name",
  imports: [FormsModule, Button, Control, FormField],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2 class="mb-3 flex items-center gap-2 font-semibold">My name</h2>
    <form class="space-y-3" (ngSubmit)="submit()">
      <pw-form-field label="Name" hint="Shown on your posts on the website, in every language.">
        <input pwInput dir="auto" name="displayName" autocomplete="name" maxlength="80" [ngModel]="name()" (ngModelChange)="name.set($event)" />
      </pw-form-field>
      <button pwButton type="submit" [disabled]="!name().trim()" [busy]="attempt.busy()">Save name</button>
      @if (done()) { <p role="status" class="text-sm text-success-soft-fg">Name saved. Your posts on the website show it now.</p> }
      @if (attempt.error()) { <p role="alert" class="text-sm text-danger">{{ attempt.error() }}</p> }
    </form>
  `,
})
export class ChangeName {
  private readonly api = inject(Api);
  private readonly auth = inject(Auth);
  /** The name as the site has it. */
  readonly stored = input.required<string>();
  readonly changed = output();
  protected readonly name = signal("");
  protected readonly done = signal(false);
  protected readonly attempt = new Attempt();
  private before = "";
  readonly renamed = computed(() => this.name().trim() !== this.stored());

  constructor() {
    // The account is read again after other changes: a name typed meanwhile stays.
    effect(() => {
      const stored = this.stored();
      this.name.update((typed) => (typed === this.before ? stored : typed));
      this.before = stored;
    });
  }

  protected async submit(): Promise<void> {
    const name = this.name().trim();
    this.done.set(false);
    const save = () => rename(this.api, this.auth.user()?.userId ?? "", name);
    if (!(await this.attempt.run(save, "Could not save the name."))) return;
    this.name.set(name);
    this.done.set(true);
    this.changed.emit();
  }
}
