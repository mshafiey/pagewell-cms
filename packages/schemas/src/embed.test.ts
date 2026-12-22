import { describe, expect, it } from "vitest";
import { EmbedLinkSchema } from "./block.js";
import { EMBED_FRAME_HOSTS, EMBED_REFUSED, embedFromLink, embedPlayer } from "./embed.js";
import { RichTextDocSchema } from "./rich-text.js";

const src = (link: string) => {
  const ref = embedFromLink(link);
  return ref && embedPlayer(ref.provider, ref.embedId)?.src;
};

describe("embeds from other sites", () => {
  it.each([
    [
      "https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=10",
      "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?autoplay=1",
    ],
    ["https://youtu.be/dQw4w9WgXcQ", "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?autoplay=1"],
    [
      "https://m.youtube.com/shorts/dQw4w9WgXcQ/",
      "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?autoplay=1",
    ],
    [
      "https://www.youtube.com/playlist?list=PLrAXtmErZgOeiKm4sgNOknGvNjby9efdf",
      "https://www.youtube-nocookie.com/embed?listType=playlist&list=PLrAXtmErZgOeiKm4sgNOknGvNjby9efdf&autoplay=1",
    ],
    ["https://vimeo.com/76979871", "https://player.vimeo.com/video/76979871?autoplay=1"],
    [
      "https://vimeo.com/76979871/0a1b2c3d4e",
      "https://player.vimeo.com/video/76979871?h=0a1b2c3d4e&autoplay=1",
    ],
    [
      "https://open.spotify.com/intl-de/episode/7makk4oTQel546B0PZlDM5?si=abc",
      "https://open.spotify.com/embed/episode/7makk4oTQel546B0PZlDM5",
    ],
    [
      "https://open.spotify.com/show/7makk4oTQel546B0PZlDM5",
      "https://open.spotify.com/embed/show/7makk4oTQel546B0PZlDM5",
    ],
    [
      "https://castbox.fm/episode/Episode-12-id2141653-id310874598?country=us",
      "https://castbox.fm/app/castbox/player/id2141653/id310874598?v=4.1.190428&autoplay=0",
    ],
    [
      "https://castbox.fm/channel/Our-podcast-id2141653",
      "https://castbox.fm/app/castbox/player/id2141653?v=4.1.190428&autoplay=0",
    ],
  ])("%s plays from the service's documented player", (link, player) => {
    expect(src(link)).toBe(player);
  });

  it.each([
    "https://evil.example/watch?v=dQw4w9WgXcQ",
    "https://youtube.com.evil.example/watch?v=dQw4w9WgXcQ",
    "https://www.youtube.com/@channel",
    "https://www.youtube.com/playlist",
    "https://www.youtube.com/channel",
    "https://www.youtube.com/premium",
    "https://open.spotify.com/user/someone",
    "javascript:alert(1)//youtube.com/watch?v=dQw4w9WgXcQ",
    '<iframe src="https://www.youtube.com/embed/dQw4w9WgXcQ"></iframe>',
    "https://x.com/someone/status/1",
    "",
  ])("refuses %s and names the allowed services", (link) => {
    const parsed = EmbedLinkSchema.safeParse(link);
    expect(parsed.success).toBe(false);
    expect(parsed.error?.issues[0]?.message).toBe(EMBED_REFUSED);
    expect(EMBED_REFUSED).toContain("YouTube, Vimeo, Spotify, Castbox");
  });

  it("a very long link is refused at once (no slow work on it)", () => {
    const long = `https://youtu.be/${"/".repeat(200_000)}x`;
    const start = Date.now();
    expect(embedFromLink(long)).toBeNull();
    expect(EmbedLinkSchema.safeParse(long).success).toBe(false);
    expect(Date.now() - start).toBeLessThan(50);
    expect(src("https://youtu.be/dQw4w9WgXcQ///")).toBe(
      "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?autoplay=1",
    );
  });

  it("an id that is not the service's has no player", () => {
    expect(embedPlayer("youtube", "a/b")).toBeNull();
    expect(embedPlayer("spotify", "user/7makk4oTQel546B0PZlDM5")).toBeNull();
    expect(embedPlayer("constructor", "dQw4w9WgXcQ")).toBeNull();
    expect(embedPlayer("vimeo", '1234"><script>')).toBeNull();
  });

  it("every player is on a listed frame host, over https", () => {
    for (const link of ["https://youtu.be/dQw4w9WgXcQ", "https://vimeo.com/76979871"]) {
      expect(EMBED_FRAME_HOSTS).toContain(/^https:\/\/[^/]+/.exec(src(link) ?? "")?.[0]);
    }
    expect(EMBED_FRAME_HOSTS.every((h) => /^https:\/\/[a-z.-]+$/.test(h))).toBe(true);
  });

  it("post text takes an embed of every service; ids stored before stay valid", () => {
    const node = (provider: string, embedId: string) =>
      RichTextDocSchema.safeParse({ type: "doc", content: [{ type: "embed", attrs: { provider, embedId } }] })
        .success;
    expect(node("youtube", "dQw4w9WgXcQ")).toBe(true);
    expect(node("spotify", "episode/7makk4oTQel546B0PZlDM5")).toBe(true);
    expect(node("dailymotion", "x1")).toBe(false);
    expect(node("youtube", "a b")).toBe(false);
  });
});
