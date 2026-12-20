// `@pagewell/plugin-sdk`: what a plugin imports (ADR 0029). A thin layer: the contract lives in
// `@pagewell/core/plugins`, so core and plugins can never disagree on it.
export {
  CORE_VERSION,
  type ContentType,
  definePlugin,
  getItem,
  type ItemReader,
  type JsonAnswer,
  listItems,
  type Parser,
  type PluginAdminRoute,
  type PluginContentTypeDef,
  type PluginContext,
  type PluginDefinition,
  type PluginGuide,
  type PluginHookHandler,
  type PluginMcpTool,
  type PluginPermission,
  type PluginPublicRoute,
  publishItem,
  saveItemDraft,
  unpublishItem,
} from "@pagewell/core/plugins";
