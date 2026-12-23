import { Injectable, inject, signal } from "@angular/core";
import type { CreateUserInput, Role, User } from "@pagewell/schemas";
import { firstValueFrom } from "rxjs";
import { ApiClient } from "../../core/api-client";
import type { Invite } from "../../people/people.api";

interface UserList {
  items: User[];
  nextCursor: string | null;
}

@Injectable({ providedIn: "root" })
export class UsersStore {
  private readonly api = inject(ApiClient);
  readonly items = signal<User[]>([]);
  readonly nextCursor = signal<string | null>(null);
  readonly error = signal<string | null>(null);

  async load(more = false): Promise<void> {
    this.error.set(null);
    try {
      const cursor = more ? this.nextCursor() : null;
      const q = cursor ? `users?limit=50&cursor=${encodeURIComponent(cursor)}` : "users?limit=50";
      const page = await firstValueFrom(this.api.get<UserList>(q));
      this.items.set(more ? [...this.items(), ...page.items] : page.items);
      this.nextCursor.set(page.nextCursor);
    } catch {
      this.error.set("Could not load users.");
    }
  }

  async invite(input: CreateUserInput): Promise<Invite> {
    const { user, invite } = await firstValueFrom(
      this.api.post<{ user: User; invite: Invite }>("users", input),
    );
    this.items.set([user, ...this.items()]);
    return invite;
  }

  /** A new invite; for a person who has signed in it is a password link, which only an owner may make. */
  newLink(id: string): Promise<Invite> {
    return firstValueFrom(this.api.post<Invite>(`users/${id}/invite`, {}));
  }

  /** Owner only for other people (30.1); the website shows the new name on their posts at once. */
  async rename(id: string, displayName: string): Promise<void> {
    await firstValueFrom(this.api.put(`users/${id}/name`, { displayName }));
    this.items.set(this.items().map((u) => (u.id === id ? { ...u, displayName } : u)));
  }

  async changeRole(id: string, role: Role): Promise<void> {
    await firstValueFrom(this.api.put(`users/${id}/role`, { role }));
    this.items.set(this.items().map((u) => (u.id === id ? { ...u, role } : u)));
  }

  async deactivate(id: string): Promise<void> {
    await firstValueFrom(this.api.post(`users/${id}/deactivate`, {}));
    this.items.set(this.items().map((u) => (u.id === id ? { ...u, status: "disabled" } : u)));
  }

  /** The way back (22.7, owner only): the person can sign in again with the role they had. */
  async reactivate(id: string): Promise<void> {
    await firstValueFrom(this.api.post(`users/${id}/reactivate`, {}));
    this.items.set(this.items().map((u) => (u.id === id ? { ...u, status: "active" } : u)));
  }

  /** Lost phone or key (17.7): an owner removes this person's passkeys and authenticator app. */
  async resetTwoFactor(id: string): Promise<void> {
    await firstValueFrom(this.api.post(`users/${id}/reset-2fa`, {}));
  }
}
