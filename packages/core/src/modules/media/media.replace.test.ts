import { beforeEach, describe, expect, it } from "vitest";
import type { Actor } from "../../actor.js";
import type { TestDeps } from "../../testing/index.js";
import { replaceMediaFile } from "./media.replace.js";
import { getMedia, uploadMedia } from "./media.service.js";
import { fileOf, mediaTestDeps, pngInput, SAMPLES, USER, wholePng } from "./media.test-utils.js";

let t: TestDeps;
const editor: Actor = { type: "user", userId: USER, role: "editor" };
const ai: Actor = { type: "ai", userId: USER, role: "owner", clientId: "c" };
const alt = [{ locale: "en" as const, alt: "A door" }];

beforeEach(async () => {
  t = await mediaTestDeps();
});

describe("replaceMediaFile", () => {
  it("puts a new file under the same id with a new key; texts stay, old files go", async () => {
    const old = await uploadMedia(t.deps, editor, pngInput(wholePng(1), alt), wholePng(1));
    const changed: string[] = [];
    t.deps.hooks.on("site:changed", (e) => void changed.push(e.area));
    const next = await replaceMediaFile(t.deps, editor, old.id, pngInput(wholePng(2)), wholePng(2));
    expect(next).toMatchObject({ id: old.id, alt, width: 800, variants: [] });
    expect(next.key).not.toBe(old.key);
    expect(await getMedia(t.deps, editor, old.id)).toMatchObject({ key: next.key, alt });
    expect([...t.storage.files.keys()]).toEqual([next.key]);
    expect(changed).toEqual(["media"]);
  });

  it("refuses a PDF in place of a photo, and the AI", async () => {
    const old = await uploadMedia(t.deps, editor, pngInput(wholePng(1)), wholePng(1));
    const pdf = { filename: "a.pdf", mimeType: "application/pdf" as const, size: 100, alt: [] };
    await expect(
      replaceMediaFile(t.deps, editor, old.id, pdf, fileOf(SAMPLES.pdf, 100)),
    ).rejects.toMatchObject({
      code: "validation",
    });
    await expect(
      replaceMediaFile(t.deps, ai, old.id, pngInput(wholePng(2)), wholePng(2)),
    ).rejects.toMatchObject({
      code: "forbidden",
    });
    expect(t.storage.files.size).toBe(1);
  });
});
