import { updatePost } from "@pagewell/core";
import { media, mediaTranslations } from "@pagewell/core/db";
import { expect, it } from "vitest";
import { addPost, type TestSite, testSite } from "./public.test-utils.js";

/** A stored photo with an alt text in two languages. */
async function addPhoto({ deps, owner }: TestSite) {
  const id = deps.ids.newId();
  await deps.db.insert(media).values({
    id,
    key: `media/2026/01/${id.toLowerCase()}.png`,
    filename: "bridge.png",
    mimeType: "image/png",
    size: 10,
    uploadedBy: owner.userId,
    createdAt: deps.clock.now(),
  });
  await deps.db.insert(mediaTranslations).values([
    { mediaId: id, locale: "en", alt: "A bridge in fog" },
    { mediaId: id, locale: "fa", alt: "پلی در مه" },
  ]);
  return id;
}

it("prints the alt text of a post's cover on the post and on its card, in the page's language", async () => {
  const site = await testSite(["en", "fa"]);
  const coverMediaId = await addPhoto(site);
  for (const [locale, alt] of [
    ["en", "A bridge in fog"],
    ["fa", "پلی در مه"],
  ] as const) {
    const post = await addPost(site, locale, `bridge-${locale}`);
    await updatePost(site.deps, site.owner, post.id, { coverMediaId });
    for (const path of [`/${locale}/bridge-${locale}/`, `/${locale}/`]) {
      expect(await (await site.call("GET", path)).text()).toContain(`alt="${alt}"`);
    }
  }
});
