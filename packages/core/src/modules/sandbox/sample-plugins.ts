import type { PluginSamples } from "../../plugins/samples.js";
import type { Sample, SampleMenuItem, SamplePage } from "./sample.js";

// The pages, posts and photos of the plugins that are on, added to a core sample (ADR 0054). Pure.

/** Points menu links at `to` instead of the page `from` (the home page a plugin replaced). */
const relink = (items: SampleMenuItem[], from: string, to: string): SampleMenuItem[] =>
  items.map((m) => ({
    ...m,
    to: "page" in m.to && m.to.page === from ? { page: to } : m.to,
    ...(m.children && { children: relink(m.children, from, to) }),
  }));

/**
 * The sample with what the plugins add after its own. A plugin page with `home` becomes the home page (the first in config order): the core home stays as a plain page, and menu links to it
 * go to the new home. A plugin page with `menu` gets a link at the end of the main menu.
 */
export function withPluginContent(sample: Sample, plugins: Omit<PluginSamples, "items">): Sample {
  const photos = [...sample.photos, ...plugins.photos];
  const terms = {
    // A plugin's ref is unique among all plugins, so it is the key too.
    categories: [...sample.categories, ...plugins.categories.map((c) => ({ ...c, key: c.ref }))],
    tags: [...(sample.tags ?? []), ...plugins.tags],
  };
  if (plugins.pages.length === 0 && plugins.posts.length === 0) return { ...sample, ...terms, photos };
  const home = plugins.pages.find((p) => p.home);
  const coreHome = sample.pages.find((p) => p.home);
  const pages: SamplePage[] = [
    ...sample.pages.map(({ home: isHome, ...p }) => (isHome && !home ? { ...p, home: isHome } : p)),
    // A plugin block is not in core's `Block` union: the sandbox checks it like any saved page.
    ...plugins.pages.map(
      (p) => ({ key: p.key, ...(p === home && { home: true as const }), t: p.t }) as SamplePage,
    ),
  ];
  const links = plugins.pages.flatMap((p) => (p.menu ? [{ label: p.menu, to: { page: p.key } }] : []));
  const menu = home && coreHome ? relink(sample.menu, coreHome.key, home.key) : sample.menu;
  return {
    ...sample,
    ...terms,
    photos,
    pages,
    posts: [
      ...sample.posts,
      ...plugins.posts.map(({ cover, tags, ...p }) => ({
        ...p,
        ...(cover && { cover: { ref: cover } }),
        ...(tags && { tags: [...tags] }),
      })),
    ],
    menu: [...menu, ...links],
  };
}
