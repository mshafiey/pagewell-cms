import { describe, expect, it } from "vitest";
import { memoryStorage } from "../ports/storage.js";
import { type CheckedPhoto, checkPhotos, storePhotos } from "./form-photos.js";

// Visitor photos (ADR 0051): a photo that cannot be cleaned is refused; a failed write leaves nothing.

const PHOTOS = { max: 2, maxBytes: 4096, permission: "posts:read" };
const FOLDER = "plugins/cam/tip/";
const photo = (): CheckedPhoto => ({ bytes: new Uint8Array([1, 2, 3]).buffer, type: "image/png" });

describe("visitor photos", () => {
  it("refuse a JPEG whose metadata cannot be read, so its GPS can never stay", () => {
    // A cut Exif segment: the lenient owner-upload strip would keep the file as is.
    const cut = new Uint8Array([
      0xff, 0xd8, 0xff, 0xe1, 0x00, 0x40, 0x45, 0x78, 0x69, 0x66, 0, 0, 0x47, 0x50, 0x53,
    ]);
    expect(() => checkPhotos([cut.buffer], PHOTOS)).toThrow(/Invalid input/);
  });

  it("wait for every write before cleaning up, so a slow write cannot land after the delete", async () => {
    const storage = memoryStorage();
    const put = storage.put.bind(storage);
    let calls = 0;
    storage.put = async (key, body, http) => {
      if (calls++ === 0) throw new Error("write failed");
      await new Promise((r) => setTimeout(r, 20)); // lands after the failure
      await put(key, body, http);
    };
    await expect(
      storePhotos(storage, FOLDER, "01JTIPS0000000000000000000", [photo(), photo()]),
    ).rejects.toThrow(/write failed/);
    await new Promise((r) => setTimeout(r, 40)); // past the slow write
    expect(storage.files.size).toBe(0);
  });
});
