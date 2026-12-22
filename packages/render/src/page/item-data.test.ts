import { describe, expect, it } from "vitest";
import { parseTemplate, renderTemplate } from "../theme-engine.js";
import { PLATFORM_TEMPLATES } from "./platform.js";
import { itemListRouteData, itemRouteData, postRouteData } from "./route-data.js";
import { viewMediaIds } from "./sections.js";
import { doc, row, siteOf } from "./site.test-utils.js";

// Plugin item pages (ADR 0042): the view's data under the theme rules.

const site = () => {
  const s = siteOf("en");
  const media = { m1: { url: "/media/a.webp", srcset: "/media/a-480.webp 480w", alt: "A" } };
  return { ...s, ctx: { ...s.ctx, media } };
};

describe("item page data", () => {
  it("drops fields ending in Html, so no plugin or owner text prints raw", () => {
    const data = itemRouteData(site(), {
      url: "/en/books/a/",
      title: "<script>x</script>",
      data: { storyHtml: "<script>alert(1)</script>", inner: { noteHtml: "<b>" } },
    }).item as Record<string, unknown>;
    expect(data).not.toHaveProperty("storyHtml");
    expect(data.inner).toEqual({});
    expect(data.title).toBe("<script>x</script>");
  });

  it("turns rich text into html made by the server and a mediaId into a photo with srcset", () => {
    const data = itemRouteData(site(), {
      url: "/en/books/a/",
      title: "A",
      data: { story: doc("Once"), photos: [{ mediaId: "m1", role: "main" }] },
    }).item as Record<string, unknown>;
    expect(data.storyHtml).toContain(">Once</p>");
    expect(data.photos).toMatchObject([
      {
        mediaId: "m1",
        role: "main",
        photo: { url: "/media/a.webp", srcset: "/media/a-480.webp 480w", alt: "A" },
      },
    ]);
  });

  it("keeps a link only when it is a site path or http(s), and never lets data load a file", () => {
    const data = itemRouteData(site(), {
      url: "/en/books/a/",
      title: "A",
      data: {
        links: [{ url: "javascript:alert(1)" }, { url: "https://example.com/x" }, { href: "/en/about/" }],
        src: "https://tracker.example/p.gif",
        photo: { srcset: "https://tracker.example/p.gif 1w" },
      },
    }).item as Record<string, unknown>;
    // A missing field is filled empty (`withOwnFields`), never with a field of the data around it.
    const links = data.links as Record<string, unknown>[];
    expect(links.map((l) => l.url)).toEqual(["", "https://example.com/x", ""]);
    expect(links[2]?.href).toBe("/en/about/");
    expect(data).not.toHaveProperty("src");
    expect(data).not.toHaveProperty("photo");
  });

  it("draws pw.picture only from a resolved media id, never from a supplied photo or cover", () => {
    const parts = PLATFORM_TEMPLATES;
    const draw = (data: Record<string, unknown>) => {
      const item = itemRouteData(site(), { url: "/en/books/a/", title: "A", data }).item;
      return renderTemplate(parseTemplate("{{#item}}{{>pw.picture}}{{/item}}"), { item }, parts);
    };
    expect(draw({ photo: { url: "/api/admin/forged" }, cover: { url: "/forged.png" } })).toBe("");
    const drawn = draw({ mediaId: "m1", photo: { url: "/api/admin/forged" } });
    expect(drawn).toContain('src="/media/a.webp"');
    expect(drawn).not.toContain("forged");
  });

  it("lets an item's own alt for the page's language win over the media library's alt", () => {
    const draw = (data: Record<string, unknown>) => {
      const item = itemRouteData(site(), { url: "/en/books/a/", title: "A", data }).item;
      return renderTemplate(parseTemplate("{{#item}}{{>pw.picture}}{{/item}}"), { item }, PLATFORM_TEMPLATES);
    };
    expect(draw({ mediaId: "m1", alt: "Blue sea at dawn" })).toContain('alt="Blue sea at dawn"');
    expect(draw({ mediaId: "m1", alt: "  " })).toContain('alt="A"');
    expect(draw({ mediaId: "m1" })).toContain('alt="A"');
    const fa = itemRouteData(site(), {
      url: "/fa/books/a/",
      title: "A",
      data: { photos: [{ mediaId: "m1", alt: "دریای آبی" }] },
    }).item as unknown as { photos: { photo: { alt: string } }[] };
    expect(fa.photos[0]?.photo.alt).toBe("دریای آبی");
  });

  const player = (data: Record<string, unknown>) =>
    (itemRouteData(site(), { url: "/en/books/a/", title: "A", data }).item as { playerHtml?: string })
      .playerHtml;

  it("turns a playerLink into a click-to-load player in the page's language", () => {
    const html = player({ playerLink: "https://youtu.be/dQw4w9WgXcQ" });
    expect(html).toContain('data-pw-embed="https://www.youtube-nocookie.com/');
    expect(html).toContain('aria-label="Play the video"');
  });

  it("gives no player for a site that is not on the list, and drops a supplied one", () => {
    expect(player({ playerLink: "https://example.com/film", playerHtml: "<script>" })).toBe("");
    expect(player({ playerHtml: "<script>" })).toBeUndefined();
  });

  it("gives a post's plugin fields their player", () => {
    const film = { videos: [{ playerLink: "https://youtu.be/dQw4w9WgXcQ" }] };
    const more = { tags: [], cards: [], fields: { "my-shop": film } };
    const { post } = postRouteData(site(), { ...row(1), body: doc("Hi") }, more);
    expect(JSON.stringify(post)).toContain("data-pw-embed=");
  });

  it("keeps the server's address over a url in the data", () => {
    const data = itemRouteData(site(), { url: "/en/books/a/", title: "A", data: { url: "/elsewhere/" } });
    expect(data.item.url).toBe("/en/books/a/");
  });

  it("gives a list its items, total and pager", () => {
    const pager = { pages: [{ n: 1, href: "/en/books/", current: true }], olderHref: "/en/books/2/" };
    const data = itemListRouteData(
      site(),
      { title: "Books", url: "/en/books/" },
      [{ url: "/en/books/a/", data: { title: "A" } }],
      3,
      pager,
    );
    expect(data.items).toEqual([{ title: "A", url: "/en/books/a/" }]);
    expect(data.pager).toEqual({
      pages: [{ n: 1, url: "/en/books/", current: true }],
      older: "/en/books/2/",
    });
  });

  it("collects every mediaId once, also inside rich text", () => {
    const body = { type: "doc", content: [{ type: "image", attrs: { mediaId: "m2" } }] };
    expect(viewMediaIds([{ photos: [{ mediaId: "m1" }, { mediaId: "m1" }], body }, { mediaId: "" }])).toEqual(
      ["m1", "m2"],
    );
  });
});
