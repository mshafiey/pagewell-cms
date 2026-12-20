import type { CreateMediaInput, Role } from "@pagewell/schemas";
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import type { Actor } from "../../actor.js";
import { auditLog, posts } from "../../db/schema/index.js";
import type { TestDeps } from "../../testing/index.js";
import { listMediaWithOrigin } from "./media.origin.js";
import {
  addMediaVariant,
  deleteMedia,
  getMedia,
  listMedia,
  purgeDeletedMedia,
  updateMedia,
  uploadMedia,
} from "./media.service.js";
import { bytes, fileOf, mediaTestDeps, OTHER, SAMPLES, USER } from "./media.test-utils.js";

let t: TestDeps;
const as = (role: Role, userId = USER): Actor => ({ type: "user", userId, role });
const editor = as("editor");
const ai: Actor = { type: "ai", userId: USER, role: "editor", clientId: "c" };

const png = (over: Partial<CreateMediaInput> = {}): CreateMediaInput => ({
  filename: "photo.png",
  mimeType: "image/png",
  size: 2000,
  width: 1200,
  height: 800,
  alt: [],
  ...over,
});
const upload = (input = png(), body = fileOf(SAMPLES.png, input.size), actor = editor) =>
  uploadMedia(t.deps, actor, input, body);
const audited = async (action: string) =>
  (await t.deps.db.select().from(auditLog).where(eq(auditLog.action, action))).at(-1);

beforeEach(async () => {
  t = await mediaTestDeps();
});

describe("uploadMedia", () => {
  it("stores the file under a server-made key, normalizes alt text and audits it", async () => {
    const alt = [{ locale: "fa" as const, alt: "عكس جلسه" }];
    const media = await upload(png({ alt }));
    expect(media.key).toMatch(/^media\/2026\/01\/[0-9a-z]{26}\.png$/);
    expect(media.alt).toEqual([{ locale: "fa", alt: "عکس جلسه" }]);
    expect(t.storage.files.get(media.key)?.http.contentType).toBe("image/png");
    expect(await audited("media.create")).toMatchObject({ targetId: media.id, viaAi: false });
  });

  it("stores a JPEG without its Exif location and saves the stored size", async () => {
    const payload = bytes("Exif", [0, 0], "II", [42, 0, 8, 0, 0, 0, 0, 0, 0, 0, 0, 0], "GPS 52N 13E");
    const exif = [0xff, 0xe1, 0, payload.length + 2, ...payload];
    const scan = [0xff, 0xda, 0, 4, 1, 2, 0xaa, 0xff, 0xd9];
    const sent = bytes([...SAMPLES.jpeg], new Array(10).fill(0), exif, scan);
    const input = png({ filename: "photo.jpg", mimeType: "image/jpeg", size: sent.length });
    const media = await upload(input, sent.buffer as ArrayBuffer);
    const stored = new TextDecoder("latin1").decode(t.storage.files.get(media.key)?.body);
    expect(stored).not.toContain("Exif");
    expect(stored).not.toContain("GPS");
    expect(media.size).toBe(sent.length - exif.length);
  });

  it("runs four queries: quota, the row, its alt texts, the audit row", async () => {
    await upload(png({ alt: [{ locale: "en", alt: "A cat" }] }));
    expect(t.queries).toHaveLength(4);
  });

  it("refuses bytes of another type, whatever the file name says", async () => {
    const html = fileOf(new TextEncoder().encode("<html><script>alert(1)</script>"));
    await expect(upload(png({ size: html.byteLength }), html)).rejects.toMatchObject({
      code: "validation",
      fields: { file: expect.any(Array) },
    });
    await expect(upload(png({ size: 100 }), fileOf(SAMPLES.pdf, 100))).rejects.toMatchObject({
      code: "validation",
    });
    expect(t.storage.files.size).toBe(0);
  });

  it("refuses a file over the type limit or not matching the declared size", async () => {
    const big = 5 * 1024 * 1024 + 1;
    await expect(upload(png({ size: big }), fileOf(SAMPLES.png, big))).rejects.toMatchObject({
      code: "payload_too_large",
    });
    await expect(upload(png({ size: 10 }), fileOf(SAMPLES.png, 20))).rejects.toMatchObject({
      code: "validation",
    });
  });

  it("lets an author and the AI upload, and marks the AI upload in the audit log", async () => {
    await expect(upload(png(), undefined, as("author"))).resolves.toMatchObject({ uploadedBy: USER });
    const media = await upload(png(), undefined, ai);
    expect(await audited("media.create")).toMatchObject({ targetId: media.id, viaAi: true });
  });
});

describe("listMediaWithOrigin", () => {
  it("marks what an AI uploaded; a person's upload is not AI-made", async () => {
    const byAi = await upload(png(), undefined, ai);
    const byPerson = await upload();
    const page = await listMediaWithOrigin(t.deps, ai, { limit: 50 });
    const aiMade = (id: string) => page.items.find((m) => m.id === id)?.aiMade;
    expect([aiMade(byAi.id), aiMade(byPerson.id)]).toEqual([true, false]);
  });
});

describe("listMedia", () => {
  it("pages newest first and finds a file by name or alt text", async () => {
    const cat = await upload(png({ filename: "cat.png" }));
    const dog = await upload(png({ filename: "x.png", alt: [{ locale: "en", alt: "A Dog" }] }));
    const first = await listMedia(t.deps, editor, { limit: 1 });
    expect(first).toEqual({ items: [dog], nextCursor: dog.id });
    const second = await listMedia(t.deps, editor, { limit: 1, cursor: dog.id });
    expect(second).toEqual({ items: [cat], nextCursor: null });
    expect((await listMedia(t.deps, editor, { limit: 9, search: "dog" })).items).toEqual([dog]);
  });
});

describe("addMediaVariant", () => {
  it("adds narrower sizes once each, in order", async () => {
    const media = await upload();
    await addMediaVariant(t.deps, editor, media.id, 960, fileOf(SAMPLES.png, 500));
    await addMediaVariant(t.deps, editor, media.id, 480, fileOf(SAMPLES.png, 300));
    expect((await getMedia(t.deps, editor, media.id)).variants).toEqual([480, 960]);
    expect(t.storage.files.has(media.key.replace(".png", "-480.png"))).toBe(true);
    await expect(
      addMediaVariant(t.deps, editor, media.id, 480, fileOf(SAMPLES.png, 300)),
    ).rejects.toMatchObject({ code: "conflict" });
  });

  it("claims a width once even when two requests race", async () => {
    const media = await upload();
    const add = () => addMediaVariant(t.deps, editor, media.id, 480, fileOf(SAMPLES.png, 300));
    const results = await Promise.allSettled([add(), add()]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect((await getMedia(t.deps, editor, media.id)).variants).toEqual([480]);
  });

  it("refuses sizes later than 15 minutes after the upload", async () => {
    const media = await upload();
    t.clock.advance(16 * 60_000);
    await expect(
      addMediaVariant(t.deps, editor, media.id, 480, fileOf(SAMPLES.png, 300)),
    ).rejects.toMatchObject({ code: "conflict" });
  });

  it("refuses a size not narrower than the original, another type, or another person", async () => {
    const media = await upload();
    const add = (width: 480 | 1600, body = fileOf(SAMPLES.png, 100), actor = editor) =>
      addMediaVariant(t.deps, actor, media.id, width, body);
    await expect(add(1600)).rejects.toMatchObject({ code: "validation" });
    await expect(add(480, fileOf(SAMPLES.jpeg, 100))).rejects.toMatchObject({ code: "validation" });
    await expect(add(480, undefined, as("editor", OTHER))).rejects.toMatchObject({ code: "forbidden" });
  });

  it("refuses sizes for a PDF", async () => {
    const pdf = await upload(
      { filename: "a.pdf", mimeType: "application/pdf", size: 100, alt: [] },
      fileOf(SAMPLES.pdf, 100),
    );
    await expect(addMediaVariant(t.deps, editor, pdf.id, 480, fileOf(SAMPLES.pdf, 50))).rejects.toMatchObject(
      { code: "validation" },
    );
  });
});

describe("updateMedia", () => {
  it("changes alt text and name, audits it and tells the live site", async () => {
    const media = await upload();
    const changed: string[] = [];
    t.deps.hooks.on("site:changed", (e) => void changed.push(e.area));
    const alt = [{ locale: "en" as const, alt: "A cat" }];
    await updateMedia(t.deps, editor, media.id, { alt, filename: "cat.png" });
    expect(await getMedia(t.deps, editor, media.id)).toMatchObject({ alt, filename: "cat.png" });
    expect(await audited("media.update")).toMatchObject({ targetId: media.id });
    expect(changed).toEqual(["media"]);
  });

  it("refuses an author, who may not edit media", async () => {
    const media = await upload();
    await expect(updateMedia(t.deps, as("author"), media.id, { alt: [] })).rejects.toMatchObject({
      code: "forbidden",
    });
  });
});

describe("deleteMedia and purgeDeletedMedia", () => {
  it("refuses the AI, even for the owner", async () => {
    const media = await upload();
    const owner: Actor = { ...ai, role: "owner" };
    await expect(deleteMedia(t.deps, owner, media.id)).rejects.toMatchObject({ code: "forbidden" });
  });

  it("hides at once, then removes files and row after 30 days; a cover loses its photo", async () => {
    const media = await upload();
    await addMediaVariant(t.deps, editor, media.id, 480, fileOf(SAMPLES.png, 100));
    const at = t.clock.now();
    const post = { id: "01J00000000000000000000P01", authorId: USER, coverMediaId: media.id };
    await t.deps.db.insert(posts).values({ ...post, createdAt: at, updatedAt: at });
    await deleteMedia(t.deps, editor, media.id);
    expect(await audited("media.delete")).toMatchObject({ targetId: media.id });
    await expect(getMedia(t.deps, editor, media.id)).rejects.toMatchObject({ code: "not_found" });
    await expect(deleteMedia(t.deps, editor, media.id)).rejects.toMatchObject({ code: "not_found" });

    expect(await purgeDeletedMedia(t.deps)).toBe(0);
    expect(t.storage.files.has(media.key)).toBe(true);
    t.clock.advance(31 * 86_400_000);
    expect(await purgeDeletedMedia(t.deps)).toBe(1);
    expect(t.storage.files.size).toBe(0);
    const [row] = await t.deps.db.select().from(posts).where(eq(posts.id, post.id));
    expect(row?.coverMediaId).toBeNull();
    expect(await audited("media.purge")).toMatchObject({ meta: { count: 1 } });
  });
});
