import { ChangeDetectionStrategy, Component, computed, inject, signal } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { ChangeDisplayNameInputSchema, CreateUserInputSchema, type Role, type User } from "@pagewell/schemas";
import { type OpenSession, readAccount } from "../../account/account.api";
import { SignInAgain } from "../../account/sign-in-again";
import { Api } from "../../core/api";
import { apiErrorMessage } from "../../core/api-client";
import { Auth } from "../../core/auth";
import type { HoldsWork } from "../../core/unsaved.guard";
import { InviteLink } from "../../people/invite-link";
import type { Invite } from "../../people/people.api";
import { mayChange, ROLES, roleName, rolesToGive } from "../../people/roles-of-people";
import { tintFor } from "../../shared/content";
import { Running } from "../../shared/running";
import { shortDate } from "../../shared/short-date";
import { Badge } from "../../shared/ui/badge";
import { Button } from "../../shared/ui/button";
import { Card } from "../../shared/ui/card";
import { ConfirmService } from "../../shared/ui/confirm-dialog";
import { EmptyState } from "../../shared/ui/empty-state";
import { Control, FormField } from "../../shared/ui/form-field";
import { PageHeader } from "../../shared/ui/page-header";
import { Table } from "../../shared/ui/table";
import { TINT_CLASSES } from "../../shared/ui/tile";
import { UsersStore } from "./users.store";

const BAD_USERNAME = "Use 3 to 32 small letters, numbers, dots or dashes, and start with a letter or number.";

@Component({
  selector: "pw-users-page",
  host: { class: "pw-kit block" },
  imports: [
    InviteLink,
    SignInAgain,
    FormsModule,
    Badge,
    Button,
    Card,
    Control,
    EmptyState,
    FormField,
    PageHeader,
    Table,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <pw-page-header title="Team" description="Invite your team and choose what each person can do." />
    <pw-sign-in-again class="mb-4" to="To give someone access" [sessions]="sessions()" />
    @if (link(); as l) { <pw-invite-link class="mb-4" [name]="l.name" [invite]="l.invite" (done)="link.set(null)" /> }
    <section pwPanel class="mb-6" aria-labelledby="us-invite">
      <h2 id="us-invite" class="mb-3 font-semibold">Invite someone</h2>
      <form class="grid items-start gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_10rem_auto]" (ngSubmit)="invite()">
        <pw-form-field label="Email" hint="Can stay empty" [error]="errors()['email']">
          <input pwInput dir="ltr" type="email" name="email" [(ngModel)]="email" />
        </pw-form-field>
        <pw-form-field label="Name" [error]="errors()['displayName']">
          <input pwInput dir="auto" name="displayName" [(ngModel)]="displayName" />
        </pw-form-field>
        <pw-form-field label="Username" hint="To sign in, like sam.lee" [error]="errors()['username']">
          <input pwInput dir="ltr" autocapitalize="none" name="username" maxlength="32" [(ngModel)]="username" />
        </pw-form-field>
        <pw-form-field label="Role" [hint]="can()">
          <select pwSelect name="role" [ngModel]="role()" (ngModelChange)="role.set($event)">
            @for (r of roles(); track r.role) { <option [value]="r.role">{{ r.name }}</option> }
          </select>
        </pw-form-field>
        <button pwButton type="submit" class="sm:mt-6" [busy]="running.is('invite')">Invite</button>
      </form>
      @if (store.error() ?? failure(); as err) { <p role="alert" class="mt-2 text-danger">{{ err }}</p> }
      @if (notice(); as n) { <p role="status" class="mt-2 text-success-soft-fg">{{ n }}</p> }
    </section>
    @if (store.items().length === 0) {
      <pw-empty-state title="No users" icon="users" tint="green" description="Invite the first person above." />
    } @else {
      <table pwTable cards>
        <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Status</th><th>Last sign-in</th><th><span class="sr-only">Actions</span></th></tr></thead>
        <tbody>
          @for (u of store.items(); track u.id) {
            <tr>
              <td class="font-medium">
                @if (renaming()?.id === u.id) {
                  <form class="flex flex-wrap items-center gap-2" (ngSubmit)="saveName()">
                    <input pwInput dir="auto" class="w-auto" name="newName" maxlength="80" [attr.aria-label]="'New name for ' + u.displayName" [(ngModel)]="newName" />
                    <button pwButton size="sm" type="submit" [busy]="running.is('name:' + u.id)">Save</button>
                    <button pwButton size="sm" type="button" variant="secondary" (click)="renaming.set(null)">Cancel</button>
                  </form>
                } @else {
                  <span class="flex items-center gap-2">
                    <span aria-hidden="true" [class]="avatar(u.id)">{{ initial(u.displayName) }}</span>
                    <span><bdi>{{ u.displayName }}</bdi><small class="block font-normal text-fg-muted" dir="ltr">{{ u.username }}</small></span>
                    @if (me()?.role === "owner") {
                      <button pwButton size="sm" variant="secondary" (click)="startRename(u)">Rename</button>
                    }
                  </span>
                }
              </td>
              <td data-label="Email" dir="ltr" class="break-all">{{ u.email }}</td>
              <td data-label="Role">
                @if (mine(u) && u.status === "active") {
                  <select pwSelect class="w-auto" [attr.aria-label]="'Role of ' + u.displayName" [ngModel]="u.role" (ngModelChange)="changeRole(u.id, $event)">
                    @for (r of roles(); track r.role) { <option [value]="r.role">{{ r.name }}</option> }
                  </select>
                } @else { {{ roleName(u.role) }} }
              </td>
              <td data-label="Status"><pw-badge [tone]="u.status === 'active' ? 'success' : 'neutral'">{{ u.status }}</pw-badge></td>
              <td data-label="Last sign-in" class="whitespace-nowrap tabular-nums text-fg-muted">{{ u.lastLoginAt ? date(u.lastLoginAt) : "never" }}</td>
              <td class="text-end max-sm:justify-end">
                @if (u.status === "active" && mine(u)) {
                  <span class="inline-flex flex-wrap justify-end gap-2">
                    @if (!u.lastLoginAt || me()?.role === "owner") {
                      <button pwButton size="sm" variant="secondary" [busy]="running.is('link:' + u.id)" (click)="newLink(u)">{{ u.lastLoginAt ? "New password link" : "New invite link" }}</button>
                    }
                    @if (me()?.role === "owner" && u.lastLoginAt) {
                      <button pwButton size="sm" variant="secondary" [busy]="running.is('reset:' + u.id)" (click)="resetTwoFactor(u.id, u.displayName)">Reset 2FA</button>
                    }
                    <button pwButton size="sm" variant="danger" [busy]="running.is('off:' + u.id)" (click)="deactivate(u.id, u.displayName)">Deactivate</button>
                  </span>
                } @else if (u.status === "disabled" && me()?.role === "owner" && mine(u)) {
                  <button pwButton size="sm" variant="secondary" [busy]="running.is('on:' + u.id)" (click)="reactivate(u.id, u.displayName)">Turn on again</button>
                }
              </td>
            </tr>
          }
        </tbody>
      </table>
      @if (store.nextCursor()) { <button pwButton variant="secondary" class="mt-4" (click)="store.load(true)">Load more</button> }
    }
  `,
})
export class UsersPage implements HoldsWork {
  protected readonly store = inject(UsersStore);
  private readonly confirm = inject(ConfirmService);
  protected readonly me = inject(Auth).user;
  protected readonly roles = computed(() => rolesToGive(this.me()?.role));
  protected readonly roleName = roleName;
  protected readonly mine = (user: User) => mayChange(this.me(), user);
  protected readonly can = computed(() => ROLES.find((r) => r.role === this.role())?.can ?? "");
  /** This person's own, to know whether the sign-in is recent. */
  protected readonly sessions = signal<OpenSession[]>([]);
  /** The link to pass on, and whose it is. */
  protected readonly link = signal<{ name: string; invite: Invite } | null>(null);
  protected email = "";
  protected displayName = "";
  protected username = "";
  /** The least power unless the person chooses more. */
  protected readonly role = signal<Role>("author");
  protected readonly errors = signal<Record<string, string>>({});
  protected readonly failure = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);

  constructor() {
    void this.store.load();
    // Only for a hint: without it the server still says to sign in again.
    readAccount(inject(Api)).then(
      ({ sessions }) => this.sessions.set(sessions),
      () => {},
    );
  }

  unsaved(): boolean {
    return !!(this.email || this.displayName || this.username);
  }

  protected readonly date = shortDate;

  protected avatar(id: string): string {
    return `grid size-8 shrink-0 place-items-center rounded-full text-sm font-bold ${TINT_CLASSES[tintFor(id)]}`;
  }

  protected initial(name: string): string {
    return name.trim().charAt(0).toUpperCase() || "?";
  }

  protected async invite(): Promise<void> {
    const r = CreateUserInputSchema.safeParse({
      ...(this.email.trim() && { email: this.email.trim() }),
      displayName: this.displayName.trim(),
      username: this.username.trim(),
      role: this.role(),
    });
    if (!r.success) {
      const problems = r.error.issues.map((i) => [String(i.path[0]), i.message]);
      this.errors.set(Object.fromEntries(problems));
      if (this.errors().username) this.errors.update((e) => ({ ...e, username: BAD_USERNAME }));
      return;
    }
    this.errors.set({});
    await this.run(
      async () => {
        this.link.set({ name: r.data.displayName, invite: await this.store.invite(r.data) });
        this.email = this.displayName = this.username = "";
      },
      "Could not invite the user.",
      "invite",
    );
  }

  /** For a person who has signed in it replaces a lost password, so ask first. */
  protected async newLink(user: User): Promise<void> {
    const name = user.displayName;
    const ok =
      !user.lastLoginAt ||
      (await this.confirm.ask({
        title: "New password link",
        message: `For a lost password: you get a link to pass on, and with it ${name} chooses a new one. They are then signed out everywhere, and their second step stays.`,
        confirmLabel: "Make the link",
      }));
    if (!ok) return;
    await this.run(
      async () => {
        this.link.set({ name, invite: await this.store.newLink(user.id) });
        scrollTo({ top: 0 });
      },
      "Could not make a new link.",
      `link:${user.id}`,
    );
  }

  /** The row whose name is being edited (owner only, 30.1). */
  protected readonly renaming = signal<User | null>(null);
  protected newName = "";

  protected startRename(user: User): void {
    this.newName = user.displayName;
    this.renaming.set(user);
  }

  protected async saveName(): Promise<void> {
    const user = this.renaming();
    const r = ChangeDisplayNameInputSchema.safeParse({ displayName: this.newName });
    if (!user) return;
    if (!r.success) return this.failure.set(r.error.issues[0]?.message ?? "Check the name");
    await this.run(
      async () => {
        await this.store.rename(user.id, r.data.displayName);
        this.renaming.set(null);
        this.notice.set(`Name saved. The website shows "${r.data.displayName}" on their posts now.`);
      },
      "Could not save the name.",
      `name:${user.id}`,
    );
  }

  protected changeRole(id: string, role: Role): Promise<void> {
    return this.run(() => this.store.changeRole(id, role), "Could not change the role.");
  }

  protected async deactivate(id: string, name: string): Promise<void> {
    const ok = await this.confirm.ask({
      title: "Deactivate user",
      message: `${name} will be signed out and cannot sign in. Their AI apps are disconnected. An owner can turn them on again later.`,
      confirmLabel: "Deactivate",
      danger: true,
    });
    if (ok) await this.run(() => this.store.deactivate(id), "Could not deactivate the user.", `off:${id}`);
  }

  protected async reactivate(id: string, name: string): Promise<void> {
    const ok = await this.confirm.ask({
      title: "Turn on again",
      message: `${name} can sign in again and gets the same role as before.`,
      confirmLabel: "Turn on again",
    });
    if (ok)
      await this.run(() => this.store.reactivate(id), "Could not turn this person on again.", `on:${id}`);
  }

  protected async resetTwoFactor(id: string, name: string): Promise<void> {
    const ok = await this.confirm.ask({
      title: "Reset 2FA",
      message: `Use this when ${name} lost their phone or security key. Their passkeys and authenticator app are removed, so they sign in with their password or an email link and set up a new one. We email them.`,
      confirmLabel: "Reset 2FA",
      danger: true,
    });
    if (!ok) return;
    await this.run(
      async () => {
        await this.store.resetTwoFactor(id);
        this.notice.set(`${name} can now sign in without a second factor.`);
      },
      "Could not reset 2FA.",
      `reset:${id}`,
    );
  }

  protected readonly running = new Running();

  private async run(fn: () => Promise<void>, fallback: string, key = "other"): Promise<void> {
    this.failure.set(null);
    this.notice.set(null);
    try {
      await this.running.run(key, fn);
    } catch (err) {
      this.failure.set(apiErrorMessage(err, fallback));
      await this.store.load();
    }
  }
}
