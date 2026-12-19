import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { loginLinks, users } from "../../db/schema/index.js";
import { createAuthTestEnv, USER } from "./auth.test.helpers.js";
import { consumeLink, issueLink, type UserLinkPurpose } from "./links.js";

let env: Awaited<ReturnType<typeof createAuthTestEnv>>;
beforeEach(async () => {
  env = await createAuthTestEnv();
});

const issue = async (purpose: UserLinkPurpose) => (await issueLink(env.deps, USER.id, purpose)).token;
const use = (token: string, purposes: UserLinkPurpose[] = ["login"]) =>
  consumeLink(env.deps, token, purposes);
const invalid = { code: "unauthenticated", message: "This link is invalid or has expired" };

describe("one-time links", () => {
  it("point at the admin origin with the token in the fragment, and store only its SHA-256", async () => {
    const link = await issueLink(env.deps, USER.id, "login");
    expect(link.url).toBe(`https://admin.example.test/admin/login/link#token=${link.token}`);
    const rows = await env.deps.db.select().from(loginLinks);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.tokenHash).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(rows)).not.toContain(link.token);
  });

  it("work once", async () => {
    const token = await issue("login");
    expect(await use(token)).toEqual({
      id: USER.id,
      username: USER.username,
      email: USER.email,
      purpose: "login",
    });
    await expect(use(token)).rejects.toMatchObject(invalid);
  });

  it("expire: external after 10 minutes, sign-in after 15, invites after 72 hours", async () => {
    const external = await issue("external");
    const login = await issue("login");
    const invite = await issue("invite");
    env.clock.advance(10 * 60 * 1000);
    await expect(use(external, ["external"])).rejects.toMatchObject(invalid);
    env.clock.advance(5 * 60 * 1000);
    await expect(use(login)).rejects.toMatchObject(invalid);
    env.clock.advance(71 * 60 * 60 * 1000);
    expect((await use(invite, ["invite"])).id).toBe(USER.id);
  });

  it("replace the older link of the same purpose only", async () => {
    const reset = await issue("reset");
    const first = await issue("login");
    const second = await issue("login");
    await expect(use(first)).rejects.toMatchObject(invalid);
    expect((await use(second)).id).toBe(USER.id);
    expect((await use(reset, ["reset"])).id).toBe(USER.id);
  });

  it("refuse another purpose, an unknown token, a setup link and a disabled user", async () => {
    const reset = await issue("reset");
    await expect(use(reset, ["login"])).rejects.toMatchObject(invalid);
    await expect(use("A".repeat(43))).rejects.toMatchObject(invalid);
    const setup = await issueLink(env.deps, null, "setup");
    await expect(use(setup.token, ["login", "reset"])).rejects.toMatchObject(invalid);
    const login = await issue("login");
    await env.deps.db.update(users).set({ status: "disabled" }).where(eq(users.id, USER.id));
    await expect(use(login)).rejects.toMatchObject(invalid);
  });

  it("stay usable when `beforeUse` throws", async () => {
    const token = await issue("reset");
    const fail = () => {
      throw new Error("bad password");
    };
    await expect(consumeLink(env.deps, token, ["reset"], fail)).rejects.toThrow("bad password");
    expect((await use(token, ["reset"])).id).toBe(USER.id);
  });
});
