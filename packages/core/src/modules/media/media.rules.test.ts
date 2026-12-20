import { describe, expect, it } from "vitest";
import { backupKey } from "../backup/backup.service.js";
import {
  allKeys,
  httpMetadataFor,
  isStorageKey,
  mediaKey,
  mediaKeyFromPath,
  sniffMimeType,
  variantKey,
} from "./media.rules.js";
import { bytes, ftyp, SAMPLES } from "./media.test-utils.js";

describe("sniffMimeType", () => {
  it.each([
    ["jpeg", "image/jpeg"],
    ["png", "image/png"],
    ["webp", "image/webp"],
    ["avif", "image/avif"],
    ["pdf", "application/pdf"],
  ] as const)("knows %s by its magic bytes", (name, type) => {
    expect(sniffMimeType(SAMPLES[name])).toBe(type);
  });

  it("finds AVIF in the compatible brands", () => {
    expect(sniffMimeType(ftyp("mif1", "miaf", "avif"))).toBe("image/avif");
    expect(sniffMimeType(ftyp("mif1", "heic"))).toBeNull();
  });

  it.each([
    ["HTML", bytes("<!doctype html><script>")],
    ["SVG", bytes('<svg xmlns="http://www.w3.org/2000/svg">')],
    ["GIF", bytes("GIF89a")],
    ["RIFF but WAVE", bytes("RIFF", [0, 0, 0, 0], "WAVEfmt ")],
    ["a Windows program", bytes("MZ", [0x90, 0])],
    ["empty", new Uint8Array()],
    ["one byte", bytes([0xff])],
  ])("refuses %s", (_name, file) => {
    expect(sniffMimeType(file)).toBeNull();
  });
});

describe("keys and headers", () => {
  it("builds the key from time and id only", () => {
    const key = mediaKey("01JC0000000000000000000ABC", "image/jpeg", "2026-03-09T10:00:00.000Z");
    expect(key).toBe("media/2026/03/01jc0000000000000000000abc.jpg");
    expect(variantKey(key, 480)).toBe("media/2026/03/01jc0000000000000000000abc-480.jpg");
    expect(allKeys({ key, variants: [480, 960] })).toHaveLength(3);
  });

  it("caches forever and downloads PDFs as attachments with a safe file name", () => {
    expect(httpMetadataFor("image/png", "a.png")).toEqual({
      contentType: "image/png",
      cacheControl: "public, max-age=31536000, immutable",
    });
    const pdf = httpMetadataFor("application/pdf", "گزارش 1.pdf");
    expect(pdf.contentDisposition).toBe(
      `attachment; filename="_____ 1.pdf"; filename*=UTF-8''${encodeURIComponent("گزارش 1.pdf")}`,
    );
  });
});

describe("mediaKeyFromPath", () => {
  it("takes a media key and a size of one", () => {
    const key = "media/2026/03/01jc0000000000000000000abc.jpg";
    expect(mediaKeyFromPath(`/${key}`)).toBe(key);
    expect(mediaKeyFromPath(`/${variantKey(key, 480)}`)).toBe(variantKey(key, 480));
  });

  it.each([
    "/media/2026/03/../../backups/site.json",
    "/media/2026/03/01jc0000000000000000000abc.jpg%2F..",
    "/backups/2026/03/01jc0000000000000000000abc.jpg",
    "/media/2026/03/Photo.jpg",
    "/",
  ])("refuses %s", (path) => {
    expect(mediaKeyFromPath(path)).toBeNull();
  });
});

describe("isStorageKey", () => {
  it("takes media keys and the backup slots", () => {
    const key = "media/2026/03/01jc0000000000000000000abc.jpg";
    expect(isStorageKey(key)).toBe(true);
    expect(isStorageKey(variantKey(key, 480))).toBe(true);
    expect(isStorageKey(backupKey("2026-03-01T00:00:00.000Z"))).toBe(true);
  });

  it("takes a plugin form's photo keys, and no other key under plugins/", () => {
    expect(isStorageKey("plugins/news_desk/tip/01jc0000000000000000000abc-1.jpg")).toBe(true);
    expect(isStorageKey("plugins/news_desk/tip/01jc0000000000000000000abc-4.jpg")).toBe(false);
    expect(isStorageKey("plugins/news_desk/tip/../x.jpg")).toBe(false);
    expect(isStorageKey("plugins/news_desk/tip/01jc0000000000000000000abc-1.svg")).toBe(false);
  });

  it("refuses paths that leave the store or name another file", () => {
    for (const key of [
      "../etc/passwd",
      "media/../../x.jpg",
      "/media/2026/03/a.jpg",
      "backups/weekly-1.json/..",
      "media\\x",
    ]) {
      expect(isStorageKey(key)).toBe(false);
    }
  });
});
