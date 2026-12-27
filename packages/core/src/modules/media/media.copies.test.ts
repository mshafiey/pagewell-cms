import type { CreateMediaInput } from "@pagewell/schemas";
import { beforeEach, describe, expect, it } from "vitest";
import type { Actor } from "../../actor.js";
import { halvingPictureSizes } from "../../ports/pictures.js";
import type { TestDeps } from "../../testing/index.js";
import { readSiteVersion } from "../live/site-version.js";
import { COPIES_CURSOR_KEY, makeCopies, makeMissingCopies } from "./media.copies.js";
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
      expect(media.variants).toEqual([240, 480, 960]);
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
        if (width === 240) throw new Error("the host says no");
        // Larger than the photo, or not a picture at all.
        return width === 480 ? new Uint8Array([...new Uint8Array(body), 0]).buffer : new ArrayBuffer(64);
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

  it("of a file that was replaced meanwhile are dropped: the new file's row never lists them", async () => {
    const photo = await upload();
    const quiet = { ...t.deps, pictures: undefined };
    let replaced: Promise<unknown> | undefined;
    // The photo gets a new file while the copies of the old one are being made.
    t.deps.pictures = {
      async resize(body) {
        replaced ??= replaceMediaFile(quiet, editor, photo.id, png(), fileOf(SAMPLES.png, 2000));
        await replaced;
        return body.slice(0, 1000);
      },
    };
    const after = await makeCopies(t.deps, photo, fileOf(SAMPLES.png, 2000));
    expect(after.key).not.toBe(photo.key);
    expect(after.variants).toEqual([]);
    expect(t.storage.files.has(copyKey(photo.key, 480))).toBe(false);
  });

  it("are made again for a new version of the file, and no PDF gets one", async () => {
    const pictures = halvingPictureSizes();
    t.deps.pictures = pictures;
    const media = await upload();
    const next = await replaceMediaFile(t.deps, editor, media.id, png(), fileOf(SAMPLES.png, 2000));
    expect(next.key).not.toBe(media.key);
    expect(next.variants).toEqual([240, 480, 960]);
    expect(t.storage.files.has(copyKey(next.key, 960))).toBe(true);
    expect(t.storage.files.has(copyKey(media.key, 960))).toBe(false);
    const made = pictures.made.length;
    const pdf = { filename: "a.pdf", mimeType: "application/pdf" as const, size: 500, alt: [] };
    await uploadMedia(t.deps, editor, { ...pdf, width: null, height: null }, fileOf(SAMPLES.pdf, 500));
    expect(pictures.made.length).toBe(made);
  });
});

describe("copies for the photos already stored", () => {
  it("makes them a few photos per run, oldest first, and then rests for the week", async () => {
    // Five photos stored while the site could not make copies.
    const stored = [];
    for (let i = 0; i < 5; i++) {
      stored.push(await upload());
      t.clock.advance(1000);
    }
    expect(await makeMissingCopies(t.deps)).toBe(0);
    const pictures = halvingPictureSizes();
    t.deps.pictures = pictures;

    const version = await readSiteVersion(t.deps);
    expect(await makeMissingCopies(t.deps)).toBe(9);
    // Stored pages still list the old copies: they are made stale, once per run.
    expect(await readSiteVersion(t.deps)).toBe(version + 1);
    expect(t.storage.files.has(copyKey(stored[0]?.key ?? "", 240))).toBe(true);
    expect(t.storage.files.has(copyKey(stored[3]?.key ?? "", 240))).toBe(false);
    expect(await makeMissingCopies(t.deps)).toBe(6);
    expect(t.storage.files.has(copyKey(stored[4]?.key ?? "", 960))).toBe(true);
    expect(await t.deps.kv.get(COPIES_CURSOR_KEY)).toBe("done");

    const made = pictures.made.length;
    const after = await readSiteVersion(t.deps);
    expect(await makeMissingCopies(t.deps)).toBe(0);
    expect(await readSiteVersion(t.deps)).toBe(after);
    expect(pictures.made.length).toBe(made);
  });

  it("goes past a photo whose copies fail or whose file is gone, and leaves a PDF alone", async () => {
    const gone = await upload();
    t.clock.advance(1000);
    const fine = await upload();
    t.clock.advance(1000);
    const pdf = { filename: "a.pdf", mimeType: "application/pdf" as const, size: 500, alt: [] };
    await uploadMedia(t.deps, editor, { ...pdf, width: null, height: null }, fileOf(SAMPLES.pdf, 500));
    await t.deps.storage.delete([gone.key]);
    t.deps.pictures = halvingPictureSizes();
    expect(await makeMissingCopies(t.deps)).toBe(3);
    expect(t.storage.files.has(copyKey(fine.key, 480))).toBe(true);
  });

  it("goes past a photo whose file cannot be read", async () => {
    const broken = await upload();
    t.clock.advance(1000);
    const fine = await upload();
    const { get } = t.deps.storage;
    t.deps.storage.get = async (key) => {
      if (key === broken.key) throw new Error("storage is down for this file");
      return get(key);
    };
    t.deps.pictures = halvingPictureSizes();
    expect(await makeMissingCopies(t.deps)).toBe(3);
    expect(t.storage.files.has(copyKey(fine.key, 480))).toBe(true);
    expect(await t.deps.kv.get(COPIES_CURSOR_KEY)).toBe("done");
  });
});
