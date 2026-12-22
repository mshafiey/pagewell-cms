import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from "@angular/core";
import type { Role, User } from "@pagewell/schemas";
import { Api } from "../core/api";
import { Attempt } from "../core/attempt";
import { Auth } from "../core/auth";
import {
  changeRole,
  giveAccessBack,
  type Invite,
  newLink,
  removeAccess,
  resetSecondStep,
} from "./people.api";
import { mayChange, roleName, rolesToGive } from "./roles-of-people";

type Asking = "" | "role" | "remove" | "reset" | "link";

/** One person in the list: who they are, and what the signed-in person may change about them. */
@Component({
  selector: "pw-person-row",
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let p = person();
    <div class="stack">
      <div>
        <strong><bdi>{{ p.displayName }}</bdi></strong> @if (p.id === me()?.userId) { (you) }
        <div class="muted">
          {{ roleName(p.role) }} · <bdi>{{ p.username }}</bdi> ·
          @if (p.status === "disabled") { no access }
          @else if (p.lastLoginAt) { last sign-in {{ when(p.lastLoginAt) }} }
          @else { has not signed in yet }
        </div>
      </div>
      @if (asking() === "role") {
        <label class="field">What {{ p.displayName }} may do
          <select (change)="role.set($any($event.target).value)">
            @for (r of roles(); track r.role) {
              <option [value]="r.role" [selected]="r.role === role()">{{ r.name }}: {{ r.can }}</option>
            }
          </select>
        </label>
        <div class="row">
          <button type="button" [disabled]="attempt.busy() || role() === p.role" (click)="saveRole()">Save</button>
          <button type="button" class="secondary" (click)="ask('')">Cancel</button>
        </div>
      } @else if (asking() === "remove") {
        <p>{{ p.displayName }} is signed out and cannot sign in any more. What they wrote stays. Only an owner can give
          the access back.</p>
        <div class="row">
          <button type="button" [disabled]="attempt.busy()" (click)="removeAccess()">Yes, remove their access</button>
          <button type="button" class="secondary" (click)="ask('')">Cancel</button>
        </div>
      } @else if (asking() === "link") {
        <p>For a lost password: you get a link to pass on, and with it they choose a new one. They are then signed out
          everywhere, and their second step stays.</p>
        <div class="row">
          <button type="button" [disabled]="attempt.busy()" (click)="makeLink()">Yes, make the link</button>
          <button type="button" class="secondary" (click)="ask('')">Cancel</button>
        </div>
      } @else if (asking() === "reset") {
        <p>For a lost phone or key: their app and passkeys are removed and they are signed out. They sign in with their password
          and can add new ones.</p>
        <div class="row">
          <button type="button" [disabled]="attempt.busy()" (click)="reset()">Yes, reset it</button>
          <button type="button" class="secondary" (click)="ask('')">Cancel</button>
        </div>
      } @else if (mine()) {
        <div class="row">
          @if (p.status === "active") {
            @if (!p.lastLoginAt) {
              <button type="button" class="secondary" [attr.aria-label]="'New invite link for ' + p.displayName" [disabled]="attempt.busy()" (click)="makeLink()">New invite link</button>
            }
            <button type="button" class="secondary" [attr.aria-label]="'Change the role of ' + p.displayName" (click)="ask('role')">Change role</button>
            @if (isOwner() && p.lastLoginAt) {
              <button type="button" class="secondary" [attr.aria-label]="'New password link for ' + p.displayName" (click)="ask('link')">New password link</button>
              <button type="button" class="secondary" [attr.aria-label]="'Reset the second step of ' + p.displayName" (click)="ask('reset')">Reset second step</button>
            }
            <button type="button" class="secondary" [attr.aria-label]="'Remove the access of ' + p.displayName" (click)="ask('remove')">Remove access</button>
          } @else if (isOwner()) {
            <button type="button" class="secondary" [attr.aria-label]="'Give access back to ' + p.displayName" [disabled]="attempt.busy()" (click)="giveBack()">Give access back</button>
          }
        </div>
      }
      @if (notice()) { <p role="status" class="ok">{{ notice() }}</p> }
      @if (attempt.error()) { <p role="alert" class="error">{{ attempt.error() }}</p> }
    </div>
  `,
})
export class PersonRow {
  private readonly api = inject(Api);
  private readonly auth = inject(Auth);
  readonly person = input.required<User>();
  /** The person as they are after a change. */
  readonly changed = output<User>();
  readonly invited = output<Invite>();
  protected readonly asking = signal<Asking>("");
  protected readonly role = signal<Role>("author");
  protected readonly notice = signal("");
  protected readonly attempt = new Attempt();
  protected readonly roleName = roleName;
  protected readonly me = this.auth.user;
  protected readonly mine = computed(() => mayChange(this.me(), this.person()));
  protected readonly isOwner = computed(() => this.me()?.role === "owner");
  protected readonly roles = computed(() => rolesToGive(this.me()?.role));
  protected readonly when = (iso: string) => new Date(iso).toLocaleDateString(document.documentElement.lang);

  protected ask(what: Asking): void {
    this.role.set(this.person().role);
    this.notice.set("");
    this.attempt.error.set("");
    this.asking.set(what);
  }

  protected saveRole(): Promise<void> {
    const role = this.role();
    return this.run(() => changeRole(this.api, this.person().id, role), "Saved.", { role });
  }

  protected removeAccess(): Promise<void> {
    const done = "They cannot sign in any more.";
    return this.run(() => removeAccess(this.api, this.person().id), done, { status: "disabled" });
  }

  protected giveBack(): Promise<void> {
    const done = "They can sign in again.";
    return this.run(() => giveAccessBack(this.api, this.person().id), done, { status: "active" });
  }

  protected reset(): Promise<void> {
    return this.run(() => resetSecondStep(this.api, this.person().id), "They have no second step now.");
  }

  protected makeLink(): Promise<boolean> {
    return this.attempt.run(async () => {
      this.invited.emit(await newLink(this.api, this.person().id));
      this.asking.set("");
    }, "Could not make a new link. Try again.");
  }

  private async run(action: () => Promise<void>, done: string, change: Partial<User> = {}): Promise<void> {
    if (!(await this.attempt.run(action, "That did not work. Try again."))) return;
    this.asking.set("");
    this.notice.set(done);
    this.changed.emit({ ...this.person(), ...change });
  }
}
