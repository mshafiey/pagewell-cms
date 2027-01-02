// Test-only: a whole server on the fakes with an owner and a small published site.
import {
  type Actor,
  createCategory,
  createDeps,
  createPage,
  createPost,
  type Deps,
  registerSearchIndex,
  registerSiteVersion,
  transitionPost,
  updateSettings,
} from "@pagewell/core";
import type { Locale, RichTextDoc } from "@pagewell/schemas";
import { createServer, type ServerOptions } from "../server.js";
import {
  type Client,
  clientFor,
  createTestPlatform,
  setUpOwner,
  type TestPlatform,
} from "../server.test-utils.js";

export const doc = (text: string): RichTextDoc => ({
  type: "doc",
  content: [{ type: "paragraph", content: [{ type: "text", text }] }],
});

export type TestSite = { platform: TestPlatform; call: Client; cookie: string; deps: Deps; owner: Actor };

/** The server with an owner, a site in two languages (the first is the main one) and nothing published yet. */
export async function testSite(
  locales: [Locale, ...Locale[]] = ["en", "fa"],
  options: ServerOptions & { limits?: NonNullable<Parameters<typeof createTestPlatform>[0]>["limits"] } = {},
): Promise<TestSite> {
  const platform = await createTestPlatform({ ...(options.limits && { limits: options.limits }) });
  const call = clientFor(createServer(options), platform);
  const { userId, cookie } = await setUpOwner(call, platform);
  const deps = createDeps(platform, "seed");
  registerSearchIndex(deps);
  registerSiteVersion(deps);
  const owner: Actor = { type: "user", userId, role: "owner" };
  await updateSettings(deps, owner, { locales, defaultLocale: locales[0] });
  return { platform, call, cookie, deps, owner };
}

/** A post in one language; published unless `draft`. */
export async function addPost(
  { deps, owner }: TestSite,
  locale: Locale,
  slug: string,
  extra: { title?: string; categoryId?: string; draft?: boolean; text?: string; featured?: boolean } = {},
) {
  const title = extra.title ?? `Post ${slug}`;
  const post = await createPost(deps, owner, {
    ...(extra.categoryId && { categoryId: extra.categoryId }),
    ...(extra.featured && { featured: true }),
    translations: [
      { locale, title, slug, summary: `About ${slug}`, body: doc(extra.text ?? `Text of ${slug}`) },
    ],
  });
  if (!extra.draft) await transitionPost(deps, owner, post.id, { to: "published" });
  return post;
}

/** A published page with one hero section. */
export async function addPage(
  { deps, owner }: TestSite,
  locale: Locale,
  slug: string,
  heading = `Heading ${slug}`,
) {
  const blocks = [{ id: deps.ids.newId(), type: "hero", data: { heading } }];
  return createPage(
    deps,
    owner,
    { translations: [{ locale, title: `Page ${slug}`, slug, blocks }] },
    { publish: true },
  );
}

export async function addCategory({ deps, owner }: TestSite, locale: Locale, slug: string) {
  return createCategory(deps, owner, {
    parentId: null,
    translations: [{ locale, name: `Topic ${slug}`, slug }],
  });
}
