import { beforeEach, describe, expect, it } from "vitest";
import type { Actor } from "../../actor.js";
import { posts, postTranslations } from "../../db/schema/index.js";
import type { TestDeps } from "../../testing/index.js";
import { fixOwnMediaAlt } from "./media.alt.js";
import { uploadMediaOnce } from "./media.once.js";
import { deleteMedia, getMedia, listMedia, uploadMedia } from "./media.service.js";
import { mediaTestDeps, PNG_END, pngInput, USER, wholePng } from "./media.test-utils.js";

let t: TestDeps;
const editor: Actor = { type: "user", userId: USER, role: "editor" };
const ai: Actor = { type: "ai", userId: USER, role: "editor", clientId: "c" };
const count = async () => (await listMedia(t.deps, editor, { limit: 50 })).items.length;
const once = (fill: number, actor = ai) =>
  uploadMediaOnce(t.deps, actor, pngInput(wholePng(fill)), wholePng(fill));

beforeEach(async () => {
  t = await mediaTestDeps();
});

describe("uploads are checked", () => {
  it("saves the pixel size of the file, not the one sent", async () => {
    const media = await uploadMedia(t.deps, editor, pngInput(wholePng(1)), wholePng(1));
    expect(media).toMatchObject({ width: 800, height: 600 });
    expect(await getMedia(t.deps, editor, media.id)).toMatchObject({ width: 800, height: 600 });
  });

  it("refuses a header that says more than 20000 pixels", async () => {
    const huge = new Uint8Array(wholePng(9));
    huge.set([0xff, 0xff, 0xff, 0xff], 16);
    const body = huge.buffer as ArrayBuffer;
    await expect(uploadMedia(t.deps, editor, pngInput(body), body)).rejects.toMatchObject({
      code: "validation",
      message: "Image is too large in pixels",
    });
  });
});

describe("uploadMediaOnce", () => {
  it("refuses a file above the AI upload limit", async () => {
    const big = new Uint8Array(701 * 1024);
    big.set(new Uint8Array(wholePng(9)));
    big.set(PNG_END, big.length - PNG_END.length);
    const body = big.buffer as ArrayBuffer;
    await expect(uploadMediaOnce(t.deps, ai, pngInput(body), body)).rejects.toMatchObject({
      code: "payload_too_large",
    });
  });

  it("gives the first media for the same bytes again: no new row, no new file", async () => {
    const first = await once(2);
    expect(first).toMatchObject({ existing: false, media: { aiMade: true, width: 800 } });
    const [rows, stored] = [await count(), t.storage.files.size];
    const again = await uploadMediaOnce(
      t.deps,
      ai,
      { ...pngInput(wholePng(2)), filename: "b.png" },
      wholePng(2),
    );
    expect(again).toMatchObject({ existing: true, media: { id: first.media.id, aiMade: true } });
    expect([await count(), t.storage.files.size]).toEqual([rows, stored]);
    expect((await once(3)).existing).toBe(false);
  });

  it("makes a new media when the earlier one was deleted", async () => {
    const first = await once(4);
    await deleteMedia(t.deps, editor, first.media.id);
    const again = await once(4);
    expect(again.existing).toBe(false);
    expect(again.media.id).not.toBe(first.media.id);
  });

  it("refuses the same bytes with a wrong type instead of answering 'already there'", async () => {
    const first = await once(5);
    const asWebp = { ...pngInput(wholePng(5)), filename: "photo.webp", mimeType: "image/webp" as const };
    await expect(uploadMediaOnce(t.deps, ai, asWebp, wholePng(5))).rejects.toMatchObject({
      code: "validation",
      message: "File content does not match its type",
    });
    expect((await once(5)).media.id).toBe(first.media.id);
  });

  it("refuses a file cut in the middle and stores nothing", async () => {
    const cut = wholePng(6).slice(0, 24);
    await expect(uploadMediaOnce(t.deps, ai, pngInput(cut), cut)).rejects.toMatchObject({
      code: "validation",
      message: "The file is broken or cut off",
    });
    expect(await count()).toBe(0);
  });

  it("fixes the alt text of its own upload when the same file comes with new texts", async () => {
    await once(7);
    const alt = [{ locale: "en" as const, alt: "A red door" }];
    const again = await uploadMediaOnce(t.deps, ai, pngInput(wholePng(7), alt), wholePng(7));
    expect(again).toMatchObject({ existing: true, altChanged: true, media: { alt } });
  });
});

describe("fixOwnMediaAlt", () => {
  const alt = [{ locale: "en" as const, alt: "New text" }];

  it("refuses a photo a person uploaded", async () => {
    const media = await uploadMedia(t.deps, editor, pngInput(wholePng(8)), wholePng(8));
    await expect(fixOwnMediaAlt(t.deps, ai, media.id, alt)).rejects.toMatchObject({
      code: "forbidden",
      message: expect.stringMatching(/did not upload/),
    });
  });

  it("refuses its own photo once a published post shows it", async () => {
    const { media } = await once(9);
    const at = t.clock.now();
    const id = "01J00000000000000000000P01";
    await t.deps.db.insert(posts).values({
      id,
      authorId: USER,
      status: "published",
      coverMediaId: media.id,
      createdAt: at,
      updatedAt: at,
    });
    const body = { type: "doc" as const, content: [] };
    await t.deps.db
      .insert(postTranslations)
      .values({ postId: id, locale: "en", title: "T", slug: "t", body });
    await expect(fixOwnMediaAlt(t.deps, ai, media.id, alt)).rejects.toMatchObject({
      message: expect.stringMatching(/live site/),
    });
    expect((await getMedia(t.deps, editor, media.id)).alt).toEqual([]);
  });

  it("changes the alt text of its own photo that nothing live shows", async () => {
    const { media } = await once(10);
    expect(await fixOwnMediaAlt(t.deps, ai, media.id, alt)).toMatchObject({ alt });
    expect((await getMedia(t.deps, editor, media.id)).alt).toEqual(alt);
  });
});
