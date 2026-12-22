import type { Role } from "@pagewell/schemas";
import { eq, sql } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import type { Actor } from "../../actor.js";
import { passkeys, totpSecrets, users } from "../../db/schema/index.js";
import { addUser, audited, createAuthTestEnv, freshFor, T0 } from "../auth/auth.test.helpers.js";
import { createSession, getSession } from "../auth/sessions.service.js";
import { authorNames, changeDisplayName, resetTwoFactor } from "./users.service.js";

const OWNER_ID = "01JC000000000000000000OWN1";
const OWNER2_ID = "01JC000000000000000000OWN2";
const ADMIN_ID = "01JC000000000000000000ADM1";
const AUTHOR_ID = "01JC000000000000000000AUT1";
const actor = (userId: string, role: Role): Actor => ({ type: "user", userId, role });
const owner = actor(OWNER_ID, "owner");

let env: Awaited<ReturnType<typeof createAuthTestEnv>>;
let changes: number;
beforeEach(async () => {
  env = await createAuthTestEnv();
  changes = 0;
  env.deps.hooks.on("site:changed", () => {
    changes++;
  });
  for (const [id, role] of [
    [OWNER_ID, "owner"],
    [OWNER2_ID, "owner"],
    [ADMIN_ID, "admin"],
    [AUTHOR_ID, "author"],
  ] as const) {
    await addUser(env.deps, { id, username: id.toLowerCase(), displayName: "Old" }, role);
  }
});
const nameOf = async (id: string) =>
  (await env.deps.db.select({ n: users.displayName }).from(users).where(eq(users.id, id)))[0]?.n;

describe("changeDisplayName", () => {
  it("lets a person change their own name and tells the live site", async () => {
    await changeDisplayName(env.deps, actor(AUTHOR_ID, "author"), AUTHOR_ID, "New Name");
    expect(await nameOf(AUTHOR_ID)).toBe("New Name");
    expect(changes).toBe(1);
    expect(await audited(env.deps, "user.rename")).toHaveLength(1);
    expect((await authorNames(env.deps, [AUTHOR_ID, AUTHOR_ID])).get(AUTHOR_ID)).toBe("New Name");
  });

  it("writes nothing when the name is the same", async () => {
    await changeDisplayName(env.deps, actor(AUTHOR_ID, "author"), AUTHOR_ID, "Old");
    expect(changes).toBe(0);
    expect(await audited(env.deps, "user.rename")).toHaveLength(0);
  });

  it("refuses another person's name unless the actor is an owner", async () => {
    for (const [who, target] of [
      [actor(ADMIN_ID, "admin"), OWNER2_ID],
      [actor(AUTHOR_ID, "author"), OWNER2_ID],
      [actor(ADMIN_ID, "admin"), AUTHOR_ID],
    ] as const) {
      await expect(changeDisplayName(env.deps, who, target, "Changed")).rejects.toMatchObject({
        code: "forbidden",
      });
    }
    await changeDisplayName(env.deps, owner, OWNER2_ID, "Second owner");
    expect(await nameOf(OWNER2_ID)).toBe("Second owner");
  });

  it("refuses the AI and a signed-in AI assistant account, and answers not found for nobody", async () => {
    const ai: Actor = { type: "ai", userId: OWNER_ID, role: "owner", clientId: "c" };
    await expect(changeDisplayName(env.deps, ai, OWNER_ID, "Bot")).rejects.toMatchObject({
      code: "forbidden",
    });
    await expect(
      changeDisplayName(env.deps, actor(AUTHOR_ID, "ai_assistant"), AUTHOR_ID, "Bot"),
    ).rejects.toMatchObject({ code: "forbidden" });
    await expect(changeDisplayName(env.deps, owner, "01JC000000000000000000NONE", "X")).rejects.toMatchObject(
      {
        code: "not_found",
      },
    );
  });
});

describe("resetTwoFactor", () => {
  const addFactors = async (userId: string) => {
    await env.deps.db.insert(passkeys).values({
      id: `key-${userId}`,
      userId,
      publicKey: sql`X'010203'`,
      name: "Key",
      createdAt: T0,
    });
    await env.deps.db
      .insert(totpSecrets)
      .values({ userId, secretEnc: "v1:a:b", backupCodeHashes: [], confirmedAt: T0, createdAt: T0 });
  };
  const factorsOf = async (userId: string) =>
    (await env.deps.db.select().from(passkeys).where(eq(passkeys.userId, userId))).length +
    (await env.deps.db.select().from(totpSecrets).where(eq(totpSecrets.userId, userId))).length;

  it("lets an owner remove another person's passkeys and authenticator app, audited, ending their sessions", async () => {
    await addFactors(ADMIN_ID);
    const { token } = await createSession(env.deps, ADMIN_ID, { method: "password" });
    expect(await resetTwoFactor(env.deps, owner, freshFor(env.deps, owner), ADMIN_ID)).toEqual({
      email: null,
      changed: true,
    });
    expect(await factorsOf(ADMIN_ID)).toBe(0);
    const [row] = await audited(env.deps, "user.two_factor_reset");
    expect(row).toMatchObject({ actorId: OWNER_ID, targetId: ADMIN_ID, meta: { passkeys: 1, totp: true } });
    await expect(getSession(env.deps, token)).rejects.toMatchObject({ code: "unauthenticated" });
    expect(await resetTwoFactor(env.deps, owner, freshFor(env.deps, owner), ADMIN_ID)).toEqual({
      email: null,
      changed: false,
    });
  });

  it("is for owners only, never on another owner or oneself", async () => {
    await addFactors(AUTHOR_ID);
    await addFactors(OWNER2_ID);
    const ai: Actor = { type: "ai", userId: OWNER_ID, role: "owner", clientId: "c" };
    for (const [by, target] of [
      [actor(ADMIN_ID, "admin"), AUTHOR_ID],
      [ai, AUTHOR_ID],
      [owner, OWNER2_ID],
      [owner, OWNER_ID],
    ] as const) {
      await expect(resetTwoFactor(env.deps, by, freshFor(env.deps, by), target)).rejects.toMatchObject({
        code: "forbidden",
      });
    }
    expect(await factorsOf(AUTHOR_ID)).toBe(2);
  });
});
