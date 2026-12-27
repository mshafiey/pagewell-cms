import type { CreateMediaInput } from "@pagewell/schemas";
import { beforeEach, describe, expect, it } from "vitest";
import type { Actor } from "../../actor.js";
import { halvingPictureSizes } from "../../ports/pictures.js";
import type { TestDeps } from "../../testing/index.js";
import { replaceMediaFile } from "./media.replace.js";
import { addMediaVariant, uploadMedia } from "./media.service.js";
import { fileOf, mediaTestDeps, SAMPLES, USER } from "./media.test-utils.js";

let t: TestDeps;
const editor: Actor = { type: "user", userId: USER, role: "editor" };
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
const upload = (actor: Actor = editor, input = png()) =>
  uploadMedia(t.deps, actor, input, fileOf(SAMPLES.png, input.size));
const copyKey = (key: string, width: number) => key.replace(".png", `-${width}.png`);

beforeEach(async () => {
  t = await mediaTestDeps();
});

describe("copies made on the server", () => {
  it("are stored beside the photo for every width narrower than it, whoever uploads", async () => {
    t.deps.pictures = halvingPictureSizes();
    for (const actor of [editor, ai]) {
      const media = await upload(actor);
      expect(media.variants).toEqual([480, 960]);
      expect(t.storage.files.get(copyKey(media.key, 480))?.http.contentType).toBe("image/png");
      expect(t.storage.files.has(copyKey(media.key, 960))).toBe(true);
      expect(t.storage.files.has(copyKey(media.key, 1600))).toBe(false);
      expect(t.storage.files.get(media.key)?.body.byteLength).toBe(2000);
    }
  });

  it("are left to the browser on a platform that cannot make them", async () => {
    const media = await upload();
    expect(media.variants).toEqual([]);
    await addMediaVariant(t.deps, editor, media.id, 480, fileOf(SAMPLES.png, 300));
  });

  it("never stop an upload: a failed or wrong copy is left out and logged", async () => {
    t.deps.pictures = {
      async resize(body, _type, width) {
        if (width === 480) throw new Error("the host says no");
        // Not smaller than the photo, and not a PNG.
        return width === 960 ? new ArrayBuffer(body.byteLength + 1) : body;
      },
    };
    const media = await upload();
    expect(media.variants).toEqual([]);
    expect(t.storage.files.size).toBe(1);
    expect(t.logs.filter((l) => l.level === "warn").map((l) => l.record.message)).toEqual(
      expect.arrayContaining(["media.copy_failed", "media.copy_refused"]),
    );
  });

  it("take the width, so the browser's copy of the same width is refused and never overwrites it", async () => {
    t.deps.pictures = halvingPictureSizes();
    const media = await upload();
    await expect(
      addMediaVariant(t.deps, editor, media.id, 480, fileOf(SAMPLES.png, 300)),
    ).rejects.toMatchObject({ code: "conflict" });
    expect(t.storage.files.get(copyKey(media.key, 480))?.body.byteLength).toBe(1000);
  });

  it("are made again for a new version of the file, and no PDF gets one", async () => {
    const pictures = halvingPictureSizes();
    t.deps.pictures = pictures;
    const media = await upload();
    const next = await replaceMediaFile(t.deps, editor, media.id, png(), fileOf(SAMPLES.png, 2000));
    expect(next.key).not.toBe(media.key);
    expect(next.variants).toEqual([480, 960]);
    expect(t.storage.files.has(copyKey(next.key, 960))).toBe(true);
    expect(t.storage.files.has(copyKey(media.key, 960))).toBe(false);
    const made = pictures.made.length;
    const pdf = { filename: "a.pdf", mimeType: "application/pdf" as const, size: 500, alt: [] };
    await uploadMedia(t.deps, editor, { ...pdf, width: null, height: null }, fileOf(SAMPLES.pdf, 500));
    expect(pictures.made.length).toBe(made);
  });
});
