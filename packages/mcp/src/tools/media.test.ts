import { describe, expect, it } from "vitest";
import { ADMIN, ADMIN_ORIGIN, postText, publish, type TestSite, testSite } from "../mcp.test-utils.js";

const ascii = (text: string) => [...text].map((c) => c.charCodeAt(0));

/** A whole PNG that says 800×600 (enough for the type and size checks), as base64. */
function pngBase64(fill = 1): string {
  const bytes = [
    ...[0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d],
    ...ascii("IHDR"),
    ...[0, 0, 3, 0x20, 0, 0, 2, 0x58, 8, 6, 0, 0, 0, 0, 0, 0, 0],
    ...[0, 0, 0, 10],
    ...ascii("IDAT"),
    ...[0x78, 0x9c, fill, ...new Array(11).fill(0)],
    ...[0, 0, 0, 0],
    ...ascii("IEND"),
    ...[0xae, 0x42, 0x60, 0x82],
  ];
  return btoa(String.fromCharCode(...bytes));
}

const upload = (site: TestSite, extra: object = {}) =>
  site.call("upload_media_to_draft", {
    filename: "photo.png",
    mimeType: "image/png",
    width: 800,
    height: 600,
    alt: [{ locale: "en", alt: "A red door" }],
    dataBase64: pngBase64(),
    ...extra,
  });

describe("upload_media_to_draft", () => {
  it("stores the photo and names what a person would fix", async () => {
    const site = await testSite();
    const photo = await upload(site, { width: 10 });
    expect(photo).toMatchObject({ width: 800, height: 600, aiMade: true, reviewUrl: `${ADMIN}/media` });
    expect(photo).not.toHaveProperty("storageKey");
    expect(photo.warnings).toEqual([
      "The file is 800×600 pixels, not 10×600 as sent; 800×600 is saved.",
      "fa: no alt text in this language",
    ]);
  });

  it("cleans a file name the library does not take, and keeps its letters", async () => {
    const site = await testSite();
    expect(await upload(site, { filename: "Old+harbour,%20dawn.png" })).toMatchObject({
      filename: "Old-harbour--20dawn.png",
    });
    expect(await upload(site, { filename: "گل+سرخ.png", dataBase64: pngBase64(2) })).toMatchObject({
      filename: "گل-سرخ.png",
    });
  });

  it("gives the earlier id for the same file again", async () => {
    const site = await testSite();
    const first = await upload(site);
    const again = await upload(site);
    expect(again).toMatchObject({ id: first.id, alreadyInLibrary: true });
  });

  it("refuses bad base64 and a post that is not a draft", async () => {
    const site = await testSite();
    expect(
      await site.refused("upload_media_to_draft", {
        filename: "a.png",
        mimeType: "image/png",
        width: 1,
        height: 1,
        dataBase64: "%%%",
      }),
    ).toContain("base64");
    const post = await site.call("create_draft_post", {
      translations: [postText("en", "live")],
      skipProfile: true,
    });
    await publish(site, "post", post.id as string);
    expect(
      await site.refused("upload_media_to_draft", {
        filename: "a.png",
        mimeType: "image/png",
        width: 1,
        height: 1,
        dataBase64: pngBase64(),
        postId: post.id,
      }),
    ).toContain("draft");
  });
});

describe("the media library", () => {
  it("lists photos without storage details, and changes the alt text of the AI's own photo", async () => {
    const site = await testSite();
    const photo = await upload(site);
    const { items } = await site.call("list_media", {});
    expect((items as object[])[0]).toMatchObject({ id: photo.id, aiMade: true });
    const alt = [
      { locale: "en", alt: "A blue door" },
      { locale: "fa", alt: "یک در آبی" },
    ];
    expect(await site.call("update_media_alt", { id: photo.id, alt })).toMatchObject({ alt });
  });
});

describe("get_upload_link", () => {
  it("gives a private link for the owner, then waits for the photo", async () => {
    const site = await testSite();
    const link = await site.call("get_upload_link", {});
    expect((link.url as string).startsWith(`${ADMIN_ORIGIN}/upload/`)).toBe(true);
    expect(await site.call("get_upload_link", { uploadId: link.uploadId })).toEqual({ status: "waiting" });
  });
});
