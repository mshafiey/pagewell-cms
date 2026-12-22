import type { RichTextDoc } from "@pagewell/schemas";
import { describe, expect, it } from "vitest";
import { renderRichText } from "../rich-text.js";
import { renderTemplate } from "../theme-engine.js";
import { PLATFORM_TEMPLATES } from "./platform.js";
import { photoOf } from "./sections.js";
import { row, siteOf } from "./site.test-utils.js";
import { cardOf } from "./site-data.js";
import { mediaSrcset, PHOTO_SIZES } from "./urls.js";

const KEY = "media/2026/11/a.webp";
const SRCSET = "/media/2026/11/a-480.webp 480w, /media/2026/11/a-960.webp 960w, /media/2026/11/a.webp 1600w";
const picture = (photo: unknown) =>
  renderTemplate(PLATFORM_TEMPLATES["pw.picture"] ?? [], { photo }, PLATFORM_TEMPLATES);
const image = (media: Record<string, unknown>) =>
  renderRichText(
    { type: "doc", content: [{ type: "image", attrs: { mediaId: "m", alt: "" } }] } as RichTextDoc,
    {
      media: { m: { url: `/${KEY}`, width: 1600, height: 900, ...media } },
    },
  );

describe("mediaSrcset", () => {
  it("lists each stored copy and the original with its width, smallest first", () => {
    expect(mediaSrcset(KEY, 1600, [480, 960])).toBe(SRCSET);
  });

  it("gives nothing for a photo without copies, so older and AI uploads keep a plain src", () => {
    expect(mediaSrcset(KEY, 1600, [])).toBeUndefined();
    expect(mediaSrcset(KEY, 1600)).toBeUndefined();
  });

  it("gives nothing without a known width and skips a copy not narrower than the original", () => {
    expect(mediaSrcset(KEY, null, [480])).toBeUndefined();
    expect(mediaSrcset(KEY, 900, [480, 960])).toBe(
      "/media/2026/11/a-480.webp 480w, /media/2026/11/a.webp 900w",
    );
  });
});

describe("photos with smaller copies", () => {
  it("pw.picture writes srcset and sizes when the photo has copies", () => {
    const photo = photoOf({ url: `/${KEY}`, srcset: SRCSET, alt: "A bowl", width: 1600, height: 900 });
    expect(picture(photo)).toBe(
      `<img src="/${KEY}" srcset="${SRCSET}" sizes="${PHOTO_SIZES}" alt="A bowl" width="1600" height="900" loading="lazy" decoding="async">`,
    );
  });

  it("pw.picture keeps the plain src for an old photo without copies", () => {
    expect(picture(photoOf({ url: `/${KEY}`, width: 800, height: 600 }))).toBe(
      `<img src="/${KEY}" alt="" width="800" height="600" loading="lazy" decoding="async">`,
    );
  });

  it("gives a post card's cover the srcset of its stored copies", () => {
    const card = cardOf(
      siteOf("en"),
      row(1, { coverWidth: 1600, coverHeight: 900, coverVariants: [480, 960] }),
    );
    expect(card.cover?.srcset).toBe(SRCSET);
    expect(cardOf(siteOf("en"), row(1)).cover).not.toHaveProperty("srcset");
  });

  it("gives a post card's cover the photo's alt text, and none when the photo has none", () => {
    expect(cardOf(siteOf("fa"), row(1, { coverAlt: "یک کاسه" })).cover?.alt).toBe("یک کاسه");
    expect(cardOf(siteOf("en"), row(1, { coverAlt: null })).cover).not.toHaveProperty("alt");
  });

  it("writes srcset for an image in rich text and leaves it out without copies", () => {
    expect(image({ srcset: SRCSET })).toContain(`srcset="${SRCSET}" sizes="${PHOTO_SIZES}"`);
    expect(image({})).not.toContain("srcset");
  });

  it("drops the whole srcset of rich text when one candidate is not a safe address", () => {
    for (const srcset of [`${SRCSET}, //evil.example/x.webp 2000w`, "javascript:x 480w", "/a.webp 2x"]) {
      expect(image({ srcset })).not.toContain("srcset");
    }
  });
});
