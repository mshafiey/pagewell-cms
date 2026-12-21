import type { Media } from "@pagewell/schemas";
import { describe, expect, it, vi } from "vitest";
import { Api } from "../core/api";
import { cleanFilename, thumbnailUrl, uploadFile, uploadImage } from "./media.api";
import { copySizes, keepCopy } from "./resize";

const ID = "01JC8X2ZQ3V5W7Y9A1B3C5D7E9";
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const blob = (bytes: number, type = "image/webp") => new Blob([new Uint8Array(bytes)], { type });
const photo = new File([new Uint8Array(1000)], "bowl.webp", { type: "image/webp" });
const prepared = {
  width: 2000,
  height: 1000,
  copies: [480, 960, 1600].map((w) => ({ width: w as 480, blob: blob(10) })),
};

describe("photo copies", () => {
  it("plans the fixed widths narrower than the photo with the ratio kept", () => {
    expect(copySizes(2000, 1000)).toEqual([
      { width: 480, height: 240 },
      { width: 960, height: 480 },
      { width: 1600, height: 800 },
    ]);
    expect(copySizes(400, 300)).toEqual([]);
  });

  it("keeps a copy only in the original's type and not larger than it", () => {
    expect(keepCopy(blob(10), blob(100))).toBe(true);
    expect(keepCopy(blob(10, "image/png"), blob(100, "image/avif"))).toBe(false);
    expect(keepCopy(blob(200), blob(100))).toBe(false);
  });
});

describe("uploadImage", () => {
  it("uploads the original with its size, then each copy at its width", async () => {
    const fetcher = vi.fn(async () => json(200, { id: ID }));
    await uploadImage(new Api(fetcher), photo, [], async () => prepared);
    const urls = fetcher.mock.calls.map((c) => (c as unknown as [string])[0]);
    expect(urls[0]).toContain("/api/admin/media?meta=");
    expect(JSON.parse(decodeURIComponent(urls[0]?.split("meta=")[1] ?? ""))).toMatchObject({
      width: 2000,
      height: 1000,
    });
    expect(urls.slice(1)).toEqual([480, 960, 1600].map((w) => `/api/admin/media/${ID}/variants/${w}`));
  });

  it("stops the copies after a refused one and still gives the stored photo", async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(json(201, { id: ID, variants: [] }))
      .mockResolvedValueOnce(json(200, { id: ID, variants: [480] }))
      .mockResolvedValue(json(413, { error: { code: "quota", message: "Storage is full" } }));
    const media = await uploadImage(new Api(fetcher), photo, [], async () => prepared);
    expect(media).toEqual({ id: ID, variants: [480] });
    expect(fetcher).toHaveBeenCalledTimes(3);
  });
});

describe("library files", () => {
  it("cleans a phone's file name to the characters the server takes", () => {
    expect(cleanFilename("IMG 12:30#1.jpg")).toBe("IMG 12-30-1.jpg");
    expect(cleanFilename(".hidden.png")).toBe("hidden.png");
    expect(cleanFilename("گل سرخ.webp")).toBe("گل سرخ.webp");
    expect(cleanFilename("???")).toBe("---");
  });

  it("sends a PDF as it is, with no pixel size and no copies", async () => {
    const fetcher = vi.fn(async () => json(201, { id: ID }));
    const pdf = new File([new Uint8Array(10)], "menu.pdf", { type: "application/pdf" });
    const prepare = vi.fn();
    await uploadFile(new Api(fetcher), pdf, prepare);
    expect(prepare).not.toHaveBeenCalled();
    const urls = fetcher.mock.calls.map((c) => (c as unknown as [string])[0]);
    expect(urls).toHaveLength(1);
    expect(JSON.parse(decodeURIComponent(urls[0]?.split("meta=")[1] ?? ""))).toMatchObject({
      filename: "menu.pdf",
      width: null,
    });
  });

  it("sends a photo with its copies, and shows the 480 px copy when there is one", async () => {
    const fetcher = vi.fn(async () => json(200, { id: ID }));
    await uploadFile(new Api(fetcher), photo, async () => prepared);
    expect(fetcher).toHaveBeenCalledTimes(4);
    const media = { key: "media/ab/bowl.webp", variants: [480, 960] } as Media;
    expect(thumbnailUrl(media)).toBe("/media/media/ab/bowl-480.webp");
    expect(thumbnailUrl({ ...media, variants: [] })).toBe("/media/media/ab/bowl.webp");
  });
});
