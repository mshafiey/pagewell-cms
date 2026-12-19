import { describe, expect, it } from "vitest";
import { CreateMediaInputSchema, MediaListQuerySchema, MediaUploadQuerySchema } from "./media.js";

const photo = { filename: "photo.jpg", mimeType: "image/jpeg", size: 1000, width: 800, height: 600 };

describe("CreateMediaInputSchema", () => {
  it("accepts an image with its pixel size and defaults alt texts to none", () => {
    expect(CreateMediaInputSchema.parse(photo).alt).toEqual([]);
  });

  it("refuses SVG, which can carry scripts", () => {
    const svg = { ...photo, filename: "logo.svg", mimeType: "image/svg+xml" };
    expect(CreateMediaInputSchema.safeParse(svg).success).toBe(false);
  });

  it("refuses a file name whose extension does not match the type", () => {
    expect(CreateMediaInputSchema.safeParse({ ...photo, filename: "photo.png" }).success).toBe(false);
  });

  it("refuses an image above its type's size cap", () => {
    expect(CreateMediaInputSchema.safeParse({ ...photo, size: 6 * 1024 * 1024 }).success).toBe(false);
  });

  it("needs pixel sizes for images and none for PDFs", () => {
    const pdf = { filename: "menu.pdf", mimeType: "application/pdf", size: 1000 };
    expect(CreateMediaInputSchema.safeParse(pdf).success).toBe(true);
    expect(CreateMediaInputSchema.safeParse({ ...pdf, width: 10, height: 10 }).success).toBe(false);
    expect(CreateMediaInputSchema.safeParse({ ...photo, width: undefined }).success).toBe(false);
  });

  it("refuses file names that start with a dot or hold a path", () => {
    for (const filename of [".htaccess.jpg", "../x.jpg", "a/b.jpg"]) {
      expect(CreateMediaInputSchema.safeParse({ ...photo, filename }).success).toBe(false);
    }
  });
});

describe("media queries", () => {
  it("reads upload metadata from a JSON query value and refuses broken JSON", () => {
    expect(MediaUploadQuerySchema.parse({ meta: JSON.stringify(photo) }).meta.filename).toBe("photo.jpg");
    expect(MediaUploadQuerySchema.safeParse({ meta: "{nope" }).success).toBe(false);
  });

  it("takes a media id as the list cursor", () => {
    expect(MediaListQuerySchema.safeParse({ cursor: "01JC8X2ZQ3V5W7Y9A1B3C5D7E9" }).success).toBe(true);
    expect(MediaListQuerySchema.safeParse({ cursor: "2026|x" }).success).toBe(false);
  });
});
