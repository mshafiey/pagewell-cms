import type { Media } from "@pagewell/schemas";
import { describe, expect, it, vi } from "vitest";
import { Api } from "../core/api";
import { cleanFilename, missingCopies, thumbnailUrl, uploadFile, uploadImage } from "./media.api";
import { copySizes, fitsAsItIs, fitWidths, type ImageTools, keepCopy, webpName } from "./resize";

const ID = "01JC8X2ZQ3V5W7Y9A1B3C5D7E9";
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const blob = (bytes: number, type = "image/webp") => new Blob([new Uint8Array(bytes)], { type });
const photo = new File([new Uint8Array(1000)], "bowl.webp", { type: "image/webp" });
const stored = (variants: number[] = []) => ({ id: ID, width: 2000, variants });

/** The browser's part, without a canvas: the photo is 2000 px wide and every asked copy is drawn. */
function images(fit: ImageTools["fit"] = async (file) => file) {
  const drawn: number[][] = [];
  const tools: ImageTools = {
    fit,
    size: async () => ({ width: 2000, height: 1000 }),
    async copies(_file, widths) {
      drawn.push([...widths]);
      return widths.map((width) => ({ width, blob: blob(10) }));
    },
  };
  return { tools, drawn };
}
const urlsOf = (fetcher: ReturnType<typeof vi.fn>) => fetcher.mock.calls.map((c) => (c as [string])[0]);
const metaOf = (url: string | undefined) => JSON.parse(decodeURIComponent(url?.split("meta=")[1] ?? ""));

describe("photo copies", () => {
  it("plans the fixed widths narrower than the photo with the ratio kept", () => {
    expect(copySizes(2000, 1000)).toEqual([
      { width: 240, height: 120 },
      { width: 480, height: 240 },
      { width: 960, height: 480 },
      { width: 1600, height: 800 },
    ]);
    expect(copySizes(2000, 1000, [960])).toEqual([{ width: 960, height: 480 }]);
    expect(copySizes(200, 150)).toEqual([]);
  });

  it("keeps a copy only in the original's type and not larger than it", () => {
    expect(keepCopy(blob(10), blob(100))).toBe(true);
    expect(keepCopy(blob(10, "image/png"), blob(100, "image/avif"))).toBe(false);
    expect(keepCopy(blob(200), blob(100))).toBe(false);
    expect(keepCopy(blob(0), blob(100))).toBe(false);
  });

  it("knows which copies a stored photo still lacks", () => {
    expect(missingCopies({ width: 2000, variants: [240, 480] })).toEqual([960, 1600]);
    expect(missingCopies({ width: 2000, variants: [240, 480, 960, 1600] })).toEqual([]);
    expect(missingCopies({ width: null, variants: [] })).toEqual([]);
  });
});

describe("the photo itself", () => {
  it("goes up untouched when the library takes its type and size", () => {
    expect(fitsAsItIs({ type: "image/jpeg", size: 5 * 1024 * 1024 })).toBe(true);
    expect(fitsAsItIs({ type: "image/jpeg", size: 5 * 1024 * 1024 + 1 })).toBe(false);
    expect(fitsAsItIs({ type: "image/gif", size: 100 })).toBe(false);
  });

  it("is tried at its own width first, then narrower, and is then a WebP", () => {
    expect(fitWidths(6000)).toEqual([6000, 5000, 4000, 3200, 2400, 1600]);
    expect(fitWidths(3000)).toEqual([3000, 2400, 1600]);
    expect(fitWidths(1200)).toEqual([1200]);
    expect(webpName("Holiday Photo.JPG")).toBe("Holiday Photo.webp");
    expect(webpName("noext")).toBe("noext.webp");
  });
});

describe("uploadImage", () => {
  it("sends the photo as it is and draws no copy when the server made them all", async () => {
    const fetcher = vi.fn(async () => json(201, stored([240, 480, 960, 1600])));
    const { tools, drawn } = images();
    const media = await uploadImage(new Api(fetcher), photo, { images: tools });
    expect(urlsOf(fetcher)).toHaveLength(1);
    expect(metaOf(urlsOf(fetcher)[0])).toMatchObject({ width: 2000, height: 1000, size: 1000 });
    expect(drawn).toEqual([]);
    expect(media.variants).toEqual([240, 480, 960, 1600]);
  });

  it("draws and sends only the copies the server did not make", async () => {
    const fetcher = vi.fn(async () => json(200, stored([240, 480])));
    const { tools, drawn } = images();
    await uploadImage(new Api(fetcher), photo, { images: tools });
    expect(drawn).toEqual([[960, 1600]]);
    expect(urlsOf(fetcher).slice(1)).toEqual([960, 1600].map((w) => `/api/admin/media/${ID}/variants/${w}`));
  });

  it("stops the copies after a refused one and still gives the stored photo", async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(json(201, stored()))
      .mockResolvedValueOnce(json(200, stored([240])))
      .mockResolvedValue(json(413, { error: { code: "quota", message: "Storage is full" } }));
    const media = await uploadImage(new Api(fetcher), photo, { images: images().tools });
    expect(media).toEqual(stored([240]));
    expect(fetcher).toHaveBeenCalledTimes(3);
  });

  it("sends the fitted file of a photo too large for the library, and a new version to its id", async () => {
    const fitted = new File([new Uint8Array(400)], "bowl.webp", { type: "image/webp" });
    const fetcher = vi.fn(async () => json(200, stored([240, 480, 960, 1600])));
    const api = new Api(fetcher);
    await uploadImage(api, photo, { images: images(async () => fitted).tools, replaces: ID });
    expect(urlsOf(fetcher)[0]).toContain(`/api/admin/media/${ID}/file?meta=`);
    expect(metaOf(urlsOf(fetcher)[0])).toMatchObject({ size: 400, filename: "bowl.webp" });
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
    const { tools, drawn } = images(vi.fn());
    await uploadFile(new Api(fetcher), pdf, { images: tools });
    expect(tools.fit).not.toHaveBeenCalled();
    expect(drawn).toEqual([]);
    const urls = fetcher.mock.calls.map((c) => (c as unknown as [string])[0]);
    expect(urls).toHaveLength(1);
    expect(JSON.parse(decodeURIComponent(urls[0]?.split("meta=")[1] ?? ""))).toMatchObject({
      filename: "menu.pdf",
      width: null,
    });
  });

  it("sends a photo through the photo's way, and shows the 480 px copy when there is one", async () => {
    const fetcher = vi.fn(async () => json(200, stored()));
    await uploadFile(new Api(fetcher), photo, { images: images().tools });
    expect(fetcher).toHaveBeenCalledTimes(5);
    const media = { key: "media/ab/bowl.webp", variants: [480, 960] } as Media;
    expect(thumbnailUrl(media)).toBe("/media/ab/bowl-480.webp");
    expect(thumbnailUrl({ ...media, variants: [] })).toBe("/media/ab/bowl.webp");
  });
});
