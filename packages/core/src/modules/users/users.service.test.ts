import type { Role } from "@pagewell/schemas";
import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import type { Actor } from "../../actor.js";
import { oauthClients, oauthGrants, sessions, userRoles, users } from "../../db/schema/index.js";
import type { Deps } from "../../deps.js";
import { addUser, audited, createAuthTestEnv, freshFor, T0 } from "../auth/auth.test.helpers.js";
import { issueLink } from "../auth/links.js";
import { setPasswordWithLink } from "../auth/login-links.service.js";
import { createSession, getSession } from "../auth/sessions.service.js";
import { disableUserRow, updateUserRole } from "./users.repo.js";
import {
  changeUserRole,
  deactivateUser,
  inviteUser,
  listUsers,
  reactivateUser,
  resetTwoFactor,
} from "./users.service.js";

/** Runs `write`, then expects exactly one new audit row for `action` (and returns it). */
async function expectAudited(deps: Deps, action: string, write: () => Promise<unknown>) {
  const before = (await audited(deps, action)).length;
  await write();
  const rows = await audited(deps, action);
  expect(rows.length, `${action} was not recorded in the audit log`).toBe(before + 1);
  return rows.at(-1) as (typeof rows)[number];
}

let env: Awaited<ReturnType<typeof createAuthTestEnv>>;
const ids: Record<string, string> = {};
const as = (name: string, role: Role): Actor => ({ type: "user", userId: ids[name] ?? name, role });
const OWNER = (): Actor => as("owner", "owner");
const ADMIN = (): Actor => as("admin", "admin");
const invite = (actor: Actor, name: string, role: Role) =>
  inviteUser(env.deps, actor, freshFor(env.deps, actor), {
    username: name.toLowerCase(),
    displayName: name,
    role,
  });

beforeAll(async () => {
  env = await createAuthTestEnv();
  await addUser(env.deps, { id: "01JC000000000000000000OWNR", username: "owner" }, "owner");
  ids.owner = "01JC000000000000000000OWNR";
  ids.admin = (await invite(OWNER(), "admin", "admin")).id;
});

describe("inviteUser", () => {
  it("creates an active user with the role and no email", async () => {
    const user = await invite(ADMIN(), "Eve", "editor");
    expect(user).toMatchObject({
      username: "eve",
      email: null,
      role: "editor",
      status: "active",
      lastLoginAt: null,
    });
  });

  it("refuses a taken username or email", async () => {
    await expect(invite(ADMIN(), "eve", "author")).rejects.toMatchObject({ code: "conflict" });
    const withEmail = {
      username: "mail1",
      email: "same@example.test",
      displayName: "M",
      role: "author" as const,
    };
    await inviteUser(env.deps, ADMIN(), freshFor(env.deps, ADMIN()), withEmail);
    await expect(
      inviteUser(env.deps, ADMIN(), freshFor(env.deps, ADMIN()), { ...withEmail, username: "mail2" }),
    ).rejects.toMatchObject({
      code: "conflict",
    });
  });

  it.each<[Role, Role]>([
    ["admin", "admin"],
    ["admin", "owner"],
    ["owner", "owner"],
    ["editor", "author"],
  ])("a %s cannot invite a %s", async (actorRole, role) => {
    await expect(invite(as("x", actorRole), `n-${actorRole}-${role}`, role)).rejects.toMatchObject({
      code: "forbidden",
    });
  });

  it("an AI actor cannot invite, even for an owner", async () => {
    const ai: Actor = { type: "ai", userId: ids.owner ?? "", role: "owner", clientId: "c" };
    await expect(invite(ai, "bot", "author")).rejects.toMatchObject({ code: "forbidden" });
  });
});

describe("audit", () => {
  it("every user write records an entry with the actor", async () => {
    const { deps } = env;
    const created = await expectAudited(deps, "user.invite", () => invite(ADMIN(), "aud", "author"));
    expect(created).toMatchObject({ actorId: ids.admin, targetType: "user", meta: { role: "author" } });
    const id = created.targetId as string;
    await expectAudited(deps, "user.change_role", () =>
      changeUserRole(deps, ADMIN(), freshFor(deps, ADMIN()), id, "editor"),
    );
    await expectAudited(deps, "user.deactivate", () => deactivateUser(deps, ADMIN(), id));
  });
});

describe("changeUserRole", () => {
  it("an admin moves an editor to author", async () => {
    const { id } = await invite(ADMIN(), "ed", "editor");
    await changeUserRole(env.deps, ADMIN(), freshFor(env.deps, ADMIN()), id, "author");
    const [row] = await env.deps.db.select().from(userRoles).where(eq(userRoles.userId, id));
    expect(row?.roleId).toBe("author");
  });

  it("refuses own role, higher targets, too-high roles and unknown users", async () => {
    const { id } = await invite(OWNER(), "ad2", "admin");
    const forbidden = { code: "forbidden" };
    await expect(
      changeUserRole(env.deps, ADMIN(), freshFor(env.deps, ADMIN()), ids.admin ?? "", "editor"),
    ).rejects.toMatchObject(forbidden);
    await expect(
      changeUserRole(env.deps, ADMIN(), freshFor(env.deps, ADMIN()), id, "editor"),
    ).rejects.toMatchObject(forbidden);
    await expect(
      changeUserRole(env.deps, ADMIN(), freshFor(env.deps, ADMIN()), ids.owner ?? "", "editor"),
    ).rejects.toMatchObject(forbidden);
    await expect(
      changeUserRole(env.deps, OWNER(), freshFor(env.deps, OWNER()), id, "owner"),
    ).rejects.toMatchObject(forbidden);
    await expect(
      changeUserRole(env.deps, ADMIN(), freshFor(env.deps, ADMIN()), "01JC0000000000000000NOPE00", "author"),
    ).rejects.toMatchObject({
      code: "not_found",
    });
  });
});

describe("giving access needs a recent sign-in", () => {
  it("refuses an invite, a higher role and turning a person on with an old one; taking power away works", async () => {
    const { deps } = env;
    const old = { userId: ids.owner ?? "", createdAt: "2025-12-31T23:44:59.000Z" };
    const stale = { code: "forbidden", message: "Sign out and sign in again to do this" };
    const input = { username: "late", displayName: "Late", role: "author" as const };
    await expect(inviteUser(deps, OWNER(), old, input)).rejects.toMatchObject(stale);
    const { id } = await invite(OWNER(), "late", "editor");
    await expect(changeUserRole(deps, OWNER(), old, id, "admin")).rejects.toMatchObject(stale);
    await changeUserRole(deps, OWNER(), old, id, "author");
    await deactivateUser(deps, OWNER(), id);
    await expect(reactivateUser(deps, OWNER(), old, id)).rejects.toMatchObject(stale);
    await expect(resetTwoFactor(deps, OWNER(), old, id)).rejects.toMatchObject(stale);
  });

  it("refuses the session of somebody else", async () => {
    const other = freshFor(env.deps, ADMIN());
    const input = { username: "swap", displayName: "Swap", role: "author" as const };
    await expect(inviteUser(env.deps, OWNER(), other, input)).rejects.toMatchObject({ code: "forbidden" });
  });
});

describe("open invites", () => {
  const works = (token: string) =>
    setPasswordWithLink(env.deps, token, "a long enough password").then(
      () => true,
      () => false,
    );
  const setRole = (id: string, role: Role) =>
    changeUserRole(env.deps, OWNER(), freshFor(env.deps, OWNER()), id, role);

  it("end for a person who gets a higher role, and only for them", async () => {
    const raised = await invite(ADMIN(), "raised", "editor");
    const other = await invite(ADMIN(), "other", "editor");
    const links = [
      await issueLink(env.deps, raised.id, "invite"),
      await issueLink(env.deps, other.id, "invite"),
    ];
    await setRole(raised.id, "admin");
    expect(await works(links[0]?.token ?? "")).toBe(false);
    expect(await works(links[1]?.token ?? "")).toBe(true);
  });

  it.each(["loses the role", "loses access"])("end when somebody who manages people %s", async (how) => {
    const name = how.replaceAll(" ", "");
    const manager = await invite(OWNER(), `boss${name}`, "admin");
    const author = await invite(OWNER(), `author${name}`, "author");
    const guest = await invite(ADMIN(), `guest${name}`, "author");
    const { token } = await issueLink(env.deps, guest.id, "invite");
    const { token: second } = await issueLink(env.deps, manager.id, "invite");
    // An author never could make one, so nothing ends with them.
    await deactivateUser(env.deps, OWNER(), author.id);
    expect(await works(second)).toBe(true);
    await (how === "loses access"
      ? deactivateUser(env.deps, OWNER(), manager.id)
      : setRole(manager.id, "editor"));
    expect(await works(token)).toBe(false);
  });
});

describe("reactivateUser", () => {
  it("lets a deactivated person sign in again with their role; old sessions stay ended", async () => {
    const { id } = await invite(ADMIN(), "back", "author");
    const { token } = await createSession(env.deps, id, { method: "password" });
    await deactivateUser(env.deps, ADMIN(), id);
    await expectAudited(env.deps, "user.reactivate", () =>
      reactivateUser(env.deps, OWNER(), freshFor(env.deps, OWNER()), id),
    );
    const [row] = await env.deps.db.select().from(users).where(eq(users.id, id));
    expect(row?.status).toBe("active");
    const list = await listUsers(env.deps, OWNER(), { limit: 50 });
    expect(list.items.find((u) => u.id === id)?.role).toBe("author");
    await expect(getSession(env.deps, token)).rejects.toMatchObject({ code: "unauthenticated" });
    const fresh = await createSession(env.deps, id, { method: "password" });
    await expect(getSession(env.deps, fresh.token)).resolves.toBeTruthy();
  });

  it("does not bring a connected AI app back: deactivate ends it, and so does turning on", async () => {
    const { id } = await invite(ADMIN(), "aiuser", "editor");
    const client = "01JC00000000000000000CLNT1";
    const grant = "01JC00000000000000000GRNT1";
    await env.deps.db
      .insert(oauthClients)
      .values({ id: client, name: "AI", redirectUris: ["https://app.example.test/cb"], createdAt: T0 });
    await env.deps.db
      .insert(oauthGrants)
      .values({ id: grant, clientId: client, userId: id, scopes: ["ai_assistant"], createdAt: T0 });
    const revokedAt = async () =>
      (await env.deps.db.select().from(oauthGrants).where(eq(oauthGrants.id, grant)))[0]?.revokedAt;
    await deactivateUser(env.deps, ADMIN(), id);
    expect(await revokedAt()).toBeTruthy();
    // a grant that is somehow still open is ended when the person is turned on
    await env.deps.db.update(oauthGrants).set({ revokedAt: null }).where(eq(oauthGrants.id, grant));
    await reactivateUser(env.deps, OWNER(), freshFor(env.deps, OWNER()), id);
    expect(await revokedAt()).toBeTruthy();
  });

  it("is for owners only, never for oneself, and does nothing to an active person", async () => {
    const { id } = await invite(ADMIN(), "back2", "author");
    await deactivateUser(env.deps, ADMIN(), id);
    await expect(reactivateUser(env.deps, ADMIN(), freshFor(env.deps, ADMIN()), id)).rejects.toMatchObject({
      code: "forbidden",
    });
    const aiOwner: Actor = { type: "ai", userId: ids.owner ?? "", role: "owner", clientId: "c" };
    await expect(reactivateUser(env.deps, aiOwner, freshFor(env.deps, aiOwner), id)).rejects.toMatchObject({
      code: "forbidden",
    });
    await expect(
      reactivateUser(env.deps, OWNER(), freshFor(env.deps, OWNER()), ids.owner ?? ""),
    ).rejects.toMatchObject({
      code: "forbidden",
    });
    const [row] = await env.deps.db.select().from(users).where(eq(users.id, id));
    expect(row?.status).toBe("disabled");
    await reactivateUser(env.deps, OWNER(), freshFor(env.deps, OWNER()), id);
    await reactivateUser(env.deps, OWNER(), freshFor(env.deps, OWNER()), id); // already active: no error, no second audit row needed
  });
});

describe("deactivateUser", () => {
  it("disables the user and ends their sessions", async () => {
    const { id } = await invite(ADMIN(), "au", "author");
    const { token } = await createSession(env.deps, id, { method: "password" });
    await deactivateUser(env.deps, ADMIN(), id);
    const [row] = await env.deps.db.select().from(users).where(eq(users.id, id));
    expect(row?.status).toBe("disabled");
    const open = await env.deps.db.select().from(sessions).where(eq(sessions.userId, id));
    expect(open.every((s) => s.revokedAt)).toBe(true);
    await expect(getSession(env.deps, token)).rejects.toMatchObject({ code: "unauthenticated" });
  });

  it("refuses self and higher-ranked users", async () => {
    await expect(deactivateUser(env.deps, ADMIN(), ids.admin ?? "")).rejects.toMatchObject({
      code: "forbidden",
    });
    await expect(deactivateUser(env.deps, ADMIN(), ids.owner ?? "")).rejects.toMatchObject({
      code: "forbidden",
    });
  });
});

describe("writes after the rank check (race guard)", () => {
  it("change nothing when the role changed since it was read", async () => {
    const { id } = await invite(ADMIN(), "racer", "author");
    expect(await updateUserRole(env.deps.db, id, "editor", "author")).toBe(false);
    expect(await disableUserRow(env.deps.db, id, "editor", T0)).toBe(false);
    const [row] = await env.deps.db.select().from(users).where(eq(users.id, id));
    expect(row?.status).toBe("active");
  });
});

describe("listUsers", () => {
  it("pages with a cursor and needs users:manage", async () => {
    const first = await listUsers(env.deps, ADMIN(), { limit: 2 });
    expect(first.items).toHaveLength(2);
    expect(first.nextCursor).toBe(first.items[1]?.id);
    const rest = await listUsers(env.deps, ADMIN(), { limit: 50, cursor: first.nextCursor ?? "" });
    expect(rest.nextCursor).toBeNull();
    expect(rest.items.map((u) => u.id)).not.toContain(first.items[0]?.id);
    await expect(listUsers(env.deps, as("e", "editor"), { limit: 2 })).rejects.toMatchObject({
      code: "forbidden",
    });
  });
});
