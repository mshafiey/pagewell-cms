import { beforeEach, describe, expect, it } from "vitest";
import type { Actor } from "../../actor.js";
import { media } from "../../db/schema/index.js";
import type { TestDeps } from "../../testing/index.js";
import { mediaUsage } from "./media.repo.js";
import {
  addMediaVariant,
  MEDIA_DAILY_BYTES_PER_PERSON,
  MEDIA_SITE_QUOTA_BYTES,
  uploadMedia,
} from "./media.service.js";
import { fileOf, mediaTestDeps, OTHER, SAMPLES, USER } from "./media.test-utils.js";

// The site's total in storage, and one person's uploads per rolling 24 hours.
let t: TestDeps;
const editor: Actor = { type: "user", userId: USER, role: "editor" };
const ai: Actor = { type: "ai", userId: USER, role: "editor", clientId: "c" };
const HOUR = 60 * 60_000;
let seq = 0;
const ago = (ms: number) => new Date(Date.parse(t.clock.now()) - ms).toISOString();

/** A row as if uploaded earlier, without its bytes (only `size` and the bytes of its copies count). */
async function existing(size: number, opts: { by?: string; at?: string; copies?: number } = {}) {
  seq += 1;
  const id = `01J0000000000000000000M${String(seq).padStart(3, "0")}`;
  await t.deps.db.insert(media).values({
    id,
    key: `media/2026/01/${id.toLowerCase()}.png`,
    filename: "old.png",
    mimeType: "image/png",
    size,
    width: 1200,
    height: 800,
    variants: opts.copies ? [480, 960] : [],
    variantBytes: opts.copies ?? 0,
    uploadedBy: opts.by ?? USER,
    createdAt: opts.at ?? t.clock.now(),
  });
}

const upload = (size = 2000, actor: Actor = editor) =>
  uploadMedia(
    t.deps,
    actor,
    { filename: "p.png", mimeType: "image/png", size, width: 1200, height: 800, alt: [] },
    fileOf(SAMPLES.png, size),
  );

beforeEach(async () => {
  t = await mediaTestDeps();
});

describe("mediaUsage", () => {
  it("counts a photo with the bytes of its copies, deleted rows too, and one person's last 24 hours", async () => {
    await existing(1000, { copies: 300 });
    await existing(500, { by: OTHER });
    await existing(200, { at: ago(25 * HOUR) });
    await t.deps.db.update(media).set({ deletedAt: t.clock.now() });
    expect(await mediaUsage(t.deps.db, USER, ago(24 * HOUR))).toEqual({ total: 2000, recentByUser: 1300 });
  });
});

describe("site quota", () => {
  it("refuses an upload that would pass the site total, for any person", async () => {
    await existing(MEDIA_SITE_QUOTA_BYTES - 1000, { by: OTHER, at: ago(90 * 24 * HOUR) });
    await expect(upload(1001)).rejects.toMatchObject({ code: "payload_too_large" });
    await expect(upload(1000)).resolves.toMatchObject({ size: 1000 });
  });
});

describe("daily limit per person", () => {
  it("refuses past the person's 24-hour limit; others and the next day are fine", async () => {
    await existing(MEDIA_DAILY_BYTES_PER_PERSON - 1000, { at: ago(HOUR) });
    await expect(upload(2000, ai)).rejects.toMatchObject({
      code: "payload_too_large",
      message: expect.stringMatching(/Daily/),
    });
    await expect(upload(2000, { ...editor, userId: OTHER })).resolves.toBeTruthy();
    t.clock.advance(24 * HOUR);
    await expect(upload(2000)).resolves.toBeTruthy();
  });
});

describe("sizes", () => {
  it("refuses a size larger than the original, and one past the quota", async () => {
    const original = await upload(2000);
    const big = addMediaVariant(t.deps, editor, original.id, 480, fileOf(SAMPLES.png, 2001));
    await expect(big).rejects.toMatchObject({ code: "validation" });
    await existing(MEDIA_DAILY_BYTES_PER_PERSON - 3000);
    const over = addMediaVariant(t.deps, editor, original.id, 480, fileOf(SAMPLES.png, 1500));
    await expect(over).rejects.toMatchObject({ code: "payload_too_large" });
  });
});
