// `@pagewell/core/public`: everything the public site may use. Reads return published,
// untrashed rows only; the only writes are the visitor forms (contact, newsletter, plugin forms). No sessions,
// no drafts, no admin services (ADR 0008). A test keeps this list read-only.

export { type KeysetStart, keysetCursor } from "../db/keyset.js";
export { AppError, type ErrorCode, toErrorResponse } from "../errors.js";
export { createLogger, type Logger } from "../logger.js";
export { requireHuman } from "../modules/auth/captcha.js";
export {
  FORM_LIMIT_PER_HOUR,
  type FormSender,
  submitContact,
  submitNewsletter,
} from "../modules/forms/forms.service.js";
export type { KeepRead } from "../modules/items/items.kept.js";
export {
  closedForSearch,
  findLiveItemList,
  findLiveItemPage,
  ITEM_LIST_MAX_PAGE,
  type ItemListPage,
  type ItemPageView,
  itemListPageCount,
  itemLocaleFor,
  itemPageFilter,
  listParams,
  viewItem,
} from "../modules/items/items.pages.js";
export {
  type ItemFilter,
  listLiveItemAddresses,
  listLiveItemSlugs,
  listPublishedItems,
} from "../modules/items/items.public.js";
export { allLiveLists, findLiveLists } from "../modules/live/lists.repo.js";
export {
  type CardFilter,
  countLiveCards,
  listCategoryTags,
  listLiveCards,
  listLiveCardsPerCategory,
  listLiveNeighbours,
} from "../modules/live/live.cards.js";
export {
  findCategory,
  findLiveHomePage,
  findLivePage,
  findLivePost,
  type LivePost,
  listCategoryNames,
  listLiveSlugs,
  listLiveTags,
} from "../modules/live/live.items.js";
export { type LivePostFields, listLivePostFields } from "../modules/live/live.post-fields.js";
export type { LiveCardRow, ReadDeps } from "../modules/live/live.rules.js";
export {
  findLiveTheme,
  findSiteMenus,
  listContentSlugs,
  listLiveAddresses,
  listLiveMedia,
  listLivePages,
  listTagNames,
} from "../modules/live/live.site.js";
export { bodyMediaIds, pageBlocks } from "../modules/live/page-doc.js";
export {
  listPublicPosts,
  lookupRedirect,
  type PublicPost,
  type PublicPostPage,
} from "../modules/live/public-posts.js";
export {
  itemFeedRow,
  listPublishedPages,
  listPublishedPosts,
  type PublishedRow,
} from "../modules/live/published-feed.js";
export {
  buildSiteData,
  livePageData,
  newestPosts,
  withLists,
} from "../modules/live/site-pages.js";
export { readSiteVersion } from "../modules/live/site-version.js";
export {
  buildSiteView,
  liveSiteRows,
  loadMedia,
  type SiteMenus,
  type SiteOptions,
  type SiteRows,
  type StoredList,
} from "../modules/live/site-view.js";
export { mediaKeyFromPath } from "../modules/media/media.rules.js";
export {
  type SearchHit,
  type SearchQuery,
  type SearchResult,
  searchContent,
} from "../modules/search/search.service.js";
export { searchKey } from "../modules/seo/search-key.js";
export { liveBrand } from "../modules/settings/settings.defaults.js";
export { loadStoredSettings, type SettingsSnapshot } from "../modules/settings/settings.load.js";
export { themeWithBlocks } from "../plugins/blocks.js";
export { PLUGIN_FORM_MAX_BYTES } from "../plugins/forms.js";
export { pluginHeadHosts, pluginHeadTags, pluginScript } from "../plugins/head.js";
// Plugin public routes: finding them; their guards and the published-only reader are wrapped in at start.
export type {
  FormBody,
  InstalledPublicForm,
  InstalledPublicRoute,
  PluginRegistry,
} from "../plugins/installed.js";
export { findItemPage, type ItemPageEntry, inSitemap, itemPages } from "../plugins/item-pages.js";
export { findPlugin, matchRoute } from "../plugins/runtime.js";
export { isPluginOn } from "../plugins/state.js";
export { itemStructuredData, postStructuredData } from "../plugins/structured-data.js";
export { ipRateKey } from "../rate-key.js";
export { type SiteTextValues, siteTextsOf } from "../widgets/site-texts.js";
export { createPublicDeps, type PublicDeps } from "./public-deps.js";
