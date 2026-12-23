import type { Role, User } from "@pagewell/schemas";
import type { Api } from "../core/api";

export type PeoplePage = { items: User[]; nextCursor: string | null };
/** A link that lets a person choose their password: works once, until `expiresAt`. */
export type Invite = { url: string; expiresAt: string; emailed: boolean };
export type NewPerson = { username: string; displayName: string; email: string; role: Role };

const one = (id: string) => `users/${encodeURIComponent(id)}`;

export const listPeople = (api: Api, cursor: string | null) =>
  api.get<PeoplePage>(cursor ? `users?cursor=${encodeURIComponent(cursor)}` : "users");

/** An empty email is left out: many people have none, and the link is passed on by hand. */
export const invitePerson = (api: Api, { email, ...person }: NewPerson) =>
  api.post<{ user: User; invite: Invite }>("users", { ...person, ...(email && { email }) });
/** A new invite; for a person who has signed in it is a password reset, which only an owner may make. */
export const newLink = (api: Api, id: string) => api.post<Invite>(`${one(id)}/invite`);

export const changeRole = (api: Api, id: string, role: Role) => api.put<void>(`${one(id)}/role`, { role });
export const removeAccess = (api: Api, id: string) => api.post<void>(`${one(id)}/deactivate`);
export const giveAccessBack = (api: Api, id: string) => api.post<void>(`${one(id)}/reactivate`);
export const resetSecondStep = (api: Api, id: string) => api.post<void>(`${one(id)}/reset-2fa`);
