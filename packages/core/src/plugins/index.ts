// `@pagewell/core/plugins`: the plugin contract (ADR 0029). What `@pagewell/plugin-sdk` re-exports for
// plugin authors, plus what the server uses to mount plugins. Everything here is semver-covered.

export { PLUGIN_FORM_INPUTS_MAX, type PluginFormInput, type PluginFormView } from "@pagewell/render";
export { listItemRevisions, restoreItemRevision } from "../modules/items/items.history.js";
export { ITEM_LIST_READS, ITEM_VIEW_READS } from "../modules/items/items.pages.js";
export {
  type ItemFilter,
  type ItemOrder,
  type ItemQuery,
  type ItemReader,
  type ItemRule,
  type ItemValue,
  type ItemWhere,
  itemReader,
  PUBLIC_ITEMS_MAX,
} from "../modules/items/items.public.js";
export {
  getItem,
  getItems,
  ITEMS_BY_ID_MAX,
  ITEMS_LIST_MAX,
  listItems,
  publishItem,
  saveItemDraft,
  unpublishItem,
} from "../modules/items/items.service.js";
export {
  deleteItemForever,
  listTrashedItems,
  restoreItem,
  trashItem,
} from "../modules/items/items.trash.js";
export {
  BLOCK_LOAD_READS,
  BLOCK_POSTS_MAX,
  type BlockLoadCall,
  type BlockPost,
  type BlockReader,
} from "../modules/live/block-data.js";
export { createPostDraft } from "../modules/posts/posts.drafts.js";
export { itemGuestLinks } from "../modules/preview-links/preview-links.answer.js";
export type { PluginPermission } from "../permissions/permissions.js";
export { themeWithBlocks } from "./blocks.js";
export { pluginPrefix } from "./context.js";
export {
  type BlockFormCall,
  type ContentType,
  definePlugin,
  type FormStore,
  type ItemFeedEntry,
  type ItemFilterCall,
  type ItemFindCall,
  type ItemListChoice,
  type ItemListFind,
  type ItemPublishCall,
  type ItemSearchCall,
  type ItemStructuredDataCall,
  type ItemView,
  type ItemViewCall,
  type JsonAnswer,
  type ParseIssue,
  type Parser,
  type PluginAdminCounter,
  type PluginAdminRoute,
  type PluginBlock,
  type PluginConfig,
  type PluginContentTypeDef,
  type PluginContext,
  type PluginDefinition,
  type PluginDeps,
  type PluginFormInbox,
  type PluginFormPhotos,
  type PluginGuide,
  type PluginHeadDef,
  type PluginHookHandler,
  type PluginItemPage,
  type PluginJob,
  type PluginMcpTool,
  type PluginPublicForm,
  type PluginPublicRoute,
  type PluginSampleBlock,
  type PluginSampleCategory,
  type PluginSampleItem,
  type PluginSamplePage,
  type PluginSamplePhoto,
  type PluginSamplePost,
  type PluginSampleTag,
  type PluginScreenDef,
  type PluginTheme,
  type PostStructuredDataCall,
  type StructuredDataMaker,
} from "./contract.js";
export { countWaiting } from "./counters.js";
export { FORM_PHOTO_MAX_BYTES, FORM_PHOTOS_MAX } from "./form-photos.js";
export {
  FORM_ENTRIES_MAX,
  type FormEntry,
  listFormEntries,
  PLUGIN_FORM_MAX_BYTES,
  purgeFormEntries,
} from "./forms.js";
export { pluginHeadHosts, pluginHeadTags, pluginScriptPath } from "./head.js";
export { getInboxEntry, INBOX_ENTRIES_MAX, listInboxEntries, setInboxStatus } from "./inbox.js";
export { claimInboxEntry, draftFromInboxEntry } from "./inbox-posts.js";
export type {
  InstalledAdminRoute,
  InstalledMcpTool,
  InstalledPlugin,
  InstalledPublicForm,
  InstalledPublicRoute,
  PluginRegistry,
} from "./installed.js";
export { itemPages, RESERVED_BASES } from "./item-pages.js";
export { pluginJobs } from "./jobs.js";
export { checkPluginMigrations, migratePlugins } from "./migrations.js";
export { allPluginPostFields, type PluginPostFieldsDef } from "./post-fields.js";
export { createPluginRegistry } from "./registry.js";
export {
  attachPluginHooks,
  findPlugin,
  listPlugins,
  matchPath,
  matchRoute,
  PLUGIN_HOOK_TIMEOUT_MS,
  pluginGuides,
  pluginTools,
} from "./runtime.js";
export { checkSampleSlugs, PLUGIN_SAMPLE_CONTENT_MAX } from "./sample-content.js";
export { PLUGIN_SAMPLE_PHOTOS_MAX } from "./sample-photos.js";
export { sampleCategoryRef, sampleItemRef, samplePhotoRef } from "./sample-refs.js";
export {
  NO_PLUGIN_SAMPLES,
  PLUGIN_SAMPLE_MAX,
  type PluginSampleSet,
  type PluginSamples,
  pluginSamples,
  sampleItemRows,
} from "./samples.js";
export { readPluginSettings } from "./settings.js";
export { isPluginOn } from "./state.js";
export { CORE_VERSION, satisfiesCaret } from "./version.js";
export { type PluginWords, pluginWordsIn } from "./words.js";
