import { ChangeDetectionStrategy, Component, inject, signal, viewChild } from "@angular/core";
import { RouterLink } from "@angular/router";
import type { User } from "@pagewell/schemas";
import { type OpenSession, readAccount } from "../account/account.api";
import { SignInAgain } from "../account/sign-in-again";
import { Api } from "../core/api";
import { Attempt } from "../core/attempt";
import type { HoldsWork } from "../core/unsaved.guard";
import { InviteLink } from "./invite-link";
import { type Invite, listPeople } from "./people.api";
import { PersonInvite } from "./person-invite";
import { PersonRow } from "./person-row";

/** Who can sign in: invite a person, change what they may do, or remove their access. */
@Component({
  selector: "pw-people",
  imports: [InviteLink, PersonInvite, PersonRow, RouterLink, SignInAgain],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { "(window:beforeunload)": "unsaved() && $event.preventDefault()" },
  template: `
    <p><a routerLink="/settings">← Settings</a></p>
    <h1>People</h1>
    <p class="muted">Your own password and name are in <a routerLink="/account">My account</a>.</p>
    <div class="stack">
      <pw-sign-in-again to="To give someone access" [sessions]="sessions()" />
      @if (link(); as link) {
        <pw-invite-link [name]="link.name" [invite]="link.invite" (done)="closeLink()" />
      }
      <pw-person-invite (invited)="add($event.user, $event.invite)" />
      @if (people(); as all) {
        <ul class="card list">
          @for (person of all; track person.id) {
            <li [attr.aria-label]="person.displayName">
              <pw-person-row [person]="person" (changed)="replace($event)" (invited)="show(person, $event)" />
            </li>
          }
        </ul>
        @if (next()) { <div><button type="button" class="secondary" [disabled]="attempt.busy()" (click)="more()">Show more</button></div> }
      } @else if (!attempt.error()) {
        <p class="muted">Loading…</p>
      }
      @if (attempt.error()) { <p role="alert" class="error">{{ attempt.error() }}</p> }
    </div>
  `,
})
export class People implements HoldsWork {
  private readonly api = inject(Api);
  protected readonly people = signal<User[] | null>(null);
  protected readonly next = signal<string | null>(null);
  /** This person's own, to know whether the sign-in is recent. */
  protected readonly sessions = signal<OpenSession[]>([]);
  /** The link to pass on, and whose it is. */
  protected readonly link = signal<{ name: string; invite: Invite } | null>(null);
  protected readonly attempt = new Attempt();
  private readonly form = viewChild(PersonInvite);

  constructor() {
    void this.more();
    // Only for a hint: without it the server still says to sign in again.
    readAccount(this.api).then(
      ({ sessions }) => this.sessions.set(sessions),
      () => {},
    );
  }

  unsaved(): boolean {
    return this.form()?.unsaved() ?? false;
  }

  protected more(): Promise<boolean> {
    return this.attempt.run(async () => {
      const { items, nextCursor } = await listPeople(this.api, this.next());
      this.people.update((all) => [...(all ?? []), ...items]);
      this.next.set(nextCursor);
    }, "Could not load the people. Reload the page.");
  }

  protected add(user: User, invite: Invite): void {
    this.people.update((all) => [user, ...(all ?? [])]);
    this.show(user, invite);
  }

  /** The link is at the top, so go there. */
  protected show(person: User, invite: Invite): void {
    this.link.set({ name: person.displayName, invite });
    scrollTo({ top: 0 });
  }

  protected closeLink(): void {
    this.link.set(null);
  }

  protected replace(person: User): void {
    this.people.update((all) => (all ?? []).map((p) => (p.id === person.id ? person : p)));
  }
}
