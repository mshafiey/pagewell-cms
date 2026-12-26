import { checkLook } from "./blocks.js";
import { fail } from "./context.js";
import type { ContentType, PluginItemPage } from "./contract.js";
import type { PluginRegistry } from "./installed.js";

// Public pages of plugin content types (ADR 0042): the checks at start. Drawing lives in the server.

/** One address word after the language: plain lowercase letters, digits and hyphens. */
const BASE = /^[a-z][a-z0-9-]{0,39}$/;
/** Words core uses, or will, right after the language. A plugin page may not take them. */
export const RESERVED_BASES = new Set([
  "api",
  "author",
  "category",
  "feed",
  "lang",
  "media",
  "page",
  "preview",
  "search",
  "tag",
]);
const MAX_PER_PAGE = 50;
export const DEFAULT_PER_PAGE = 12;

/** A content type with public pages, the plugin it belongs to and the names of its visitor forms. */
export type ItemPageEntry = {
  pluginId: string;
  type: ContentType;
  page: PluginItemPage<unknown>;
  forms: readonly string[];
};

/** True while a type's pages are in the sitemap: always, unless the plugin said why not (ADR 0058). */
export const inSitemap = (page: PluginItemPage<unknown>): boolean =>
  page.sitemap === undefined || page.sitemap === true;

/** `sitemap` is left out, `true`, or `{ off }` with a reason: a page is never dropped without one. */
function checkSitemap(pluginId: string, page: PluginItemPage<unknown>): void {
  const sitemap: unknown = page.sitemap;
  if (sitemap === undefined || sitemap === true) return;
  const off = (sitemap as { off?: unknown } | null)?.off;
  if (typeof off !== "string" || off.trim().length < 10 || off.length > 200)
    fail(
      pluginId,
      `page ${page.base}: to leave pages out of the sitemap give { off: "<why, 10 to 200 characters>" }`,
    );
}

const PARAM = /^[a-z][a-z0-9_-]{0,29}$/;
const MAX_PARAMS = 12;

const areParams = (params: unknown): boolean =>
  Array.isArray(params) &&
  params.length > 0 &&
  params.length <= MAX_PARAMS &&
  new Set(params).size === params.length &&
  params.every((p) => PARAM.test(p));

/** `list.find`: plain names, each once, and functions. */
function checkFind(pluginId: string, { base, list }: PluginItemPage<unknown>): void {
  const find = list?.find;
  if (!find) return;
  const { params, choose, more } = find;
  if (!areParams(params))
    fail(pluginId, `page ${base}: find.params are 1 to ${MAX_PARAMS} different names like "kind"`);
  if (typeof choose !== "function") fail(pluginId, `page ${base}: find.choose is not a function`);
  if (more !== undefined && typeof more !== "function")
    fail(pluginId, `page ${base}: find.more is not a function`);
}

/** `page` of `contentTypes.register`: a safe base and templates that pass the theme checks. */
export function checkItemPage(pluginId: string, page: PluginItemPage<unknown>): void {
  const { base } = page;
  if (!BASE.test(base)) fail(pluginId, `invalid page base: ${base}`);
  if (RESERVED_BASES.has(base)) fail(pluginId, `page base ${base} is a core address`);
  if (typeof page.view !== "function") fail(pluginId, `page ${base}: view is not a function`);
  if (page.filter !== undefined && typeof page.filter !== "function")
    fail(pluginId, `page ${base}: filter is not a function`);
  if (page.closedForSearch !== undefined && typeof page.closedForSearch !== "function")
    fail(pluginId, `page ${base}: closedForSearch is not a function`);
  if (page.structuredData !== undefined && typeof page.structuredData !== "function")
    fail(pluginId, `page ${base}: structuredData is not a function`);
  if (page.feed !== undefined && typeof page.feed !== "function")
    fail(pluginId, `page ${base}: feed is not a function`);
  checkSitemap(pluginId, page);
  const css = page.css ?? "";
  checkLook(pluginId, `item-${base}`, page.template, css);
  if (!page.list) return;
  const per = page.list.perPage ?? DEFAULT_PER_PAGE;
  if (!Number.isInteger(per) || per < 1 || per > MAX_PER_PAGE)
    fail(pluginId, `page ${base}: perPage is 1 to ${MAX_PER_PAGE}`);
  checkFind(pluginId, page);
  checkLook(pluginId, `items-${base}`, page.list.template, "");
}

/** Every content type with public pages, in config order. */
export const itemPages = (registry: PluginRegistry): ItemPageEntry[] =>
  registry.flatMap((p) =>
    p.contentTypes.flatMap((type) =>
      type.page ? [{ pluginId: p.id, type, page: type.page, forms: p.publicForms.map((f) => f.name) }] : [],
    ),
  );

/** Two content types (of one plugin or two) cannot share an address. A start error, never a request. */
export function checkPageBases(registry: PluginRegistry): void {
  const seen = new Map<string, string>();
  for (const { pluginId, type, page } of itemPages(registry)) {
    const owner = seen.get(page.base);
    if (owner) fail(pluginId, `page base ${page.base} is already used by ${owner}`);
    seen.set(page.base, type.id);
  }
}

/** The content type whose pages live at `base`. */
export const findItemPage = (registry: PluginRegistry, base: string): ItemPageEntry | undefined =>
  itemPages(registry).find((e) => e.page.base === base);
