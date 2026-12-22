import { ChangeDetectionStrategy, Component, computed, inject, output, signal } from "@angular/core";
import type { Role, User } from "@pagewell/schemas";
import { Api, problemOf } from "../core/api";
import { Attempt } from "../core/attempt";
import { Auth } from "../core/auth";
import { TextField } from "../forms/text-field";
import { type Invite, invitePerson } from "./people.api";
import { rolesToGive } from "./roles-of-people";

/** The form for a new person: name, sign-in name, an email if they have one, and what they may do. */
@Component({
  selector: "pw-person-invite",
  imports: [TextField],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: block;
    }
  `,
  template: `
    <form class="card stack" (submit)="$event.preventDefault(); invite()">
      <h2>Invite someone</h2>
      <pw-text-field label="Name" [max]="80" [value]="name()" [problem]="problem('displayName')" (changed)="name.set($event)" />
      <pw-text-field label="Username" dir="ltr" [max]="32" hint="They sign in with it: small letters and numbers, like sam.lee."
        [value]="username()" [problem]="problem('username') && badUsername" (changed)="username.set($event)" />
      <pw-text-field label="Email (you can leave it empty)" type="email" dir="ltr" [value]="email()" [problem]="problem('email')"
        (changed)="email.set($event)" />
      <fieldset>
        <legend>What they may do</legend>
        @for (r of roles(); track r.role) {
          <label class="choice">
            <input type="radio" name="role" [checked]="role() === r.role" (change)="role.set(r.role)" />
            <span>{{ r.name }} <span class="muted">{{ r.can }}</span></span>
          </label>
        }
      </fieldset>
      <div><button type="submit" [disabled]="attempt.busy() || !name().trim() || !username().trim()">Invite</button></div>
      @if (attempt.error()) { <p role="alert" class="error">{{ attempt.error() }}</p> }
    </form>
  `,
})
export class PersonInvite {
  private readonly api = inject(Api);
  private readonly auth = inject(Auth);
  readonly invited = output<{ user: User; invite: Invite }>();
  protected readonly name = signal("");
  protected readonly username = signal("");
  protected readonly email = signal("");
  /** The least power unless the person chooses more. */
  protected readonly role = signal<Role>("author");
  protected readonly attempt = new Attempt();
  private readonly refusal = signal<unknown>(null);
  protected readonly roles = computed(() => rolesToGive(this.auth.user()?.role));
  readonly unsaved = computed(() => !!(this.name() || this.username() || this.email()));

  protected readonly badUsername =
    "Use 3 to 32 small letters, numbers, dots or dashes, and start with a letter or number.";

  protected problem(field: string): string {
    return problemOf(this.refusal(), field);
  }

  protected async invite(): Promise<void> {
    this.refusal.set(null);
    const person = {
      displayName: this.name().trim(),
      username: this.username().trim(),
      email: this.email().trim(),
      role: this.role(),
    };
    await this.attempt.run(
      async () => {
        this.invited.emit(await invitePerson(this.api, person));
        for (const field of [this.name, this.username, this.email]) field.set("");
      },
      "Could not invite them. Try again.",
      (err) => {
        this.refusal.set(err);
        const marked = ["displayName", "username", "email"].some((field) => this.problem(field));
        if (marked) this.attempt.error.set("Not sent. Correct the marked field.");
      },
    );
  }
}
