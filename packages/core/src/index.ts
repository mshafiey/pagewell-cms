export type { Actor } from "./actor.js";
export { createDeps, type Deps } from "./deps.js";
export {
  AppError,
  ERROR_STATUS,
  type ErrorBody,
  type ErrorCode,
  type ErrorResponse,
  type FieldErrors,
  toErrorResponse,
} from "./errors.js";
export { createHooks, type HookEvents, type HookHandler, type Hooks } from "./hooks.js";
export {
  createLogger,
  type LogFields,
  type Logger,
  type LogLevel,
  type LogSink,
  redact,
  scrub,
} from "./logger.js";
export {
  type AuditInput,
  type AuditPage,
  listAudit,
  purgeOldAudit,
  recordAudit,
} from "./modules/audit/audit.service.js";
export { DEFAULT_BRAND, DEFAULT_SETTINGS } from "./modules/settings/settings.defaults.js";
export {
  loadStoredSettings,
  onlyAllowedPlugins,
  type SettingsSnapshot,
} from "./modules/settings/settings.load.js";
export { getSettings, SETTINGS_CACHE_KEY, updateSettings } from "./modules/settings/settings.service.js";
export { emitSiteChanged, requireHumanPermission, type SiteArea } from "./modules/site-changed.js";
export { assertSlugsFree, type LocaleSlug } from "./modules/slugs.js";
export type { TrashKind } from "./modules/trash/trash.repo.js";
export {
  deleteForever,
  emptyTrash,
  purgeOldTrash,
  TRASH_BATCH,
  TRASH_KEEP_DAYS,
} from "./modules/trash/trash.service.js";
export {
  aiDraftsOnly,
  can,
  isAiSafe,
  type LiveItem,
  type PluginPermission,
  registerPermissions,
  requireLiveRight,
  requirePermission,
} from "./permissions/permissions.js";
export { BUILTIN_ROLES, CORE_PERMISSIONS, type CorePermission, roleRank } from "./permissions/roles.js";
export { isPluginOn, mayHavePlugin } from "./plugins/state.js";
export { ipRateKey } from "./rate-key.js";
