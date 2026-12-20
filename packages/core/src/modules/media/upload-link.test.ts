import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import type { Actor } from "../../actor.js";
import { oauthClients, oauthGrants, userRoles } from "../../db/schema/index.js";
import { clockMs } from "../../ports/clock.js";
import type { Kv } from "../../ports/kv.js";
import type { TestDeps } from "../../testing/index.js";
import { mediaTestDeps, USER, wholePng } from "./media.test-utils.js";
import {
  newUploadLink,
  openUploadLink,
  UPLOAD_LINK_MS,
  uploadLinkResult,
  useUploadLink,
} from "./upload-link.js";

const GRANT = "01J0000000000000000000GRNT";
const CLIENT = "01J0000000000000000000CLNT";
const aiWith = (grantId: string | undefined): Actor => ({
  type: "ai",
  userId: USER,
  role: "editor",
  clientId: CLIENT,
  grantId,
});
const ai = () => aiWith(GRANT);
const png = () => ({ bytes: wholePng(1), mimeType: "image/png" });

/** Workers KV's rule in a fake: a second write (put or delete) to a key within a second is refused. */
function oneWritePerSecond(kv: Kv, now: () => number): Kv {
  const last = new Map<string, number>();
  const write = (key: string) => {
    const at = last.get(key);
    if (at !== undefined && now() - at < 1000) throw new Error("429 Too Many Requests");
    last.set(key, now());
  };
  return {
    get: (key) => kv.get(key),
    put: async (key, value, options) => {
      write(key);
      await kv.put(key, value, options);
    },
    delete: async (key) => {
      write(key);
      await kv.delete(key);
    },
  };
}

let t: TestDeps;
beforeEach(async () => {
  t = await mediaTestDeps();
  const createdAt = t.clock.now();
  await t.deps.db.insert(userRoles).values({ userId: USER, roleId: "editor" });
  await t.deps.db.insert(oauthClients).values({ id: CLIENT, name: "App", redirectUris: [], createdAt });
  const grant = { id: GRANT, clientId: CLIENT, userId: USER, scopes: [], createdAt };
  await t.deps.db.insert(oauthGrants).values(grant);
});

describe("the upload link", () => {
  it("stores the dropped photo as the AI's upload and gives it to that AI only", async () => {
    const link = await newUploadLink(t.deps, ai());
    expect(await uploadLinkResult(t.deps, ai(), link.uploadId)).toEqual({ status: "waiting" });
    const media = await useUploadLink(t.deps, link.token, png());
    expect(media).toMatchObject({ uploadedBy: USER, width: 800, height: 600 });
    expect(await uploadLinkResult(t.deps, ai(), link.uploadId)).toMatchObject({
      status: "done",
      media: { id: media.id },
    });
    expect(await uploadLinkResult(t.deps, aiWith("01J0000000000000000000OTHR"), link.uploadId)).toEqual({
      status: "waiting",
    });
  });

  it("takes one file only", async () => {
    const link = await newUploadLink(t.deps, ai());
    await useUploadLink(t.deps, link.token, png());
    expect(await openUploadLink(t.deps, link.token)).toBeNull();
    await expect(useUploadLink(t.deps, link.token, png())).rejects.toMatchObject({ code: "not_found" });
  });

  it("runs out after 30 minutes", async () => {
    const link = await newUploadLink(t.deps, ai());
    t.clock.advance(UPLOAD_LINK_MS);
    await expect(useUploadLink(t.deps, link.token, png())).rejects.toMatchObject({ code: "not_found" });
  });

  it("refuses a link whose connection was revoked", async () => {
    const link = await newUploadLink(t.deps, ai());
    await t.deps.db.update(oauthGrants).set({ revokedAt: t.clock.now() }).where(eq(oauthGrants.id, GRANT));
    await expect(useUploadLink(t.deps, link.token, png())).rejects.toMatchObject({ code: "forbidden" });
  });

  it("refuses a file that is not a photo, and the link stays usable", async () => {
    const link = await newUploadLink(t.deps, ai());
    const pdf = { bytes: new TextEncoder().encode("%PDF-1.7").buffer, mimeType: "application/pdf" };
    await expect(useUploadLink(t.deps, link.token, pdf)).rejects.toMatchObject({ code: "validation" });
    expect(await openUploadLink(t.deps, link.token)).not.toBeNull();
  });

  it("refuses a forged or changed token", async () => {
    const link = await newUploadLink(t.deps, ai());
    expect(await openUploadLink(t.deps, `${link.token}x`)).toBeNull();
    expect(await openUploadLink(t.deps, "e30.abc")).toBeNull();
  });

  it("is given only to a connected AI app, never to a person", async () => {
    const person: Actor = { type: "user", userId: USER, role: "owner" };
    await expect(newUploadLink(t.deps, person)).rejects.toMatchObject({ code: "forbidden" });
    await expect(newUploadLink(t.deps, aiWith(undefined))).rejects.toMatchObject({ code: "forbidden" });
  });

  it("keeps to one write a second per key, as Workers KV asks", async () => {
    t.deps.kv = oneWritePerSecond(t.deps.kv, () => clockMs(t.clock));
    const link = await newUploadLink(t.deps, ai());
    const media = await useUploadLink(t.deps, link.token, png());
    expect(await uploadLinkResult(t.deps, ai(), link.uploadId)).toMatchObject({ media: { id: media.id } });
    expect(await openUploadLink(t.deps, link.token)).toBeNull();
  });

  it("frees the link after a failed upload, in a minute when the store refuses the quick delete", async () => {
    t.deps.kv = oneWritePerSecond(t.deps.kv, () => clockMs(t.clock));
    const storage = t.deps.storage;
    t.deps.storage = { ...storage, put: () => Promise.reject(new Error("storage down")) };
    const link = await newUploadLink(t.deps, ai());
    await expect(useUploadLink(t.deps, link.token, png())).rejects.toThrow("storage down");
    expect(await openUploadLink(t.deps, link.token)).toBeNull();
    t.clock.advance(60_000);
    t.deps.storage = storage;
    expect(await useUploadLink(t.deps, link.token, png())).toMatchObject({ uploadedBy: USER });
  });

  it("frees the link at once after a failed upload when the store allows the delete", async () => {
    const storage = t.deps.storage;
    t.deps.storage = { ...storage, put: () => Promise.reject(new Error("storage down")) };
    const link = await newUploadLink(t.deps, ai());
    await expect(useUploadLink(t.deps, link.token, png())).rejects.toThrow("storage down");
    expect(await openUploadLink(t.deps, link.token)).not.toBeNull();
  });
});
