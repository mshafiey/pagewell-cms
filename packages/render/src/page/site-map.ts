import type { SiteData, SiteDataPost } from "@pagewell/schemas";

// The whole-site data in pieces an AI chat can hold. The whole site of a big website is hundreds of KB, so the
// AI first reads a map (every route, record and list by name, no sections) and then one route's whole data.

/** Every address and record by name, without sections, list entries or post bodies. */
export function siteMap(data: SiteData) {
  const { pages, posts, lists, ...rest } = data;
  return {
    ...rest,
    pages: pages.map(({ sections, ...p }) => ({ ...p, sections: sections.map((s) => s.kind) })),
    posts: posts.slice(0, 10),
    lists: Object.values(lists).map(({ entries, ...l }) => ({ ...l, entries: entries.length })),
  };
}

/** A post's whole text, read only when its own route is asked for. */
export type PostBody = (post: SiteDataPost) => Promise<{ bodyHtml: string } | undefined>;

/** What a theme's template for this route sees on top of the site (the page, the post, or a category's posts). */
export async function routeData(data: SiteData, path: string, body: PostBody) {
  const route = data.routes.find((r) => r.path === path);
  if (!route) return undefined;
  const base = {
    route,
    site: data.site,
    menus: data.menus,
    locales: data.locales,
    words: data.words,
  };
  if (route.type === "home" || route.type === "page") {
    return { ...base, page: data.pages.find((p) => p.id === route.id) };
  }
  if (route.type === "post") {
    const post = data.posts.find((p) => p.id === route.id);
    return post && { ...base, post: { ...post, ...(await body(post)) } };
  }
  if (route.type === "category") {
    const category = data.categories.find((c) => c.id === route.id);
    return (
      category && {
        ...base,
        category,
        posts: data.posts.filter((p) => p.category?.id === route.id),
      }
    );
  }
  return base;
}
