import {
  BrandSchema,
  BusinessProfileSchema,
  type PresetId,
  PresetIdSchema,
  type SandboxView,
  type SiteType,
} from "@pagewell/schemas";
import type { Actor } from "../../actor.js";
import type { Deps } from "../../deps.js";
import { AppError } from "../../errors.js";
import { requirePermission } from "../../permissions/permissions.js";
import { NO_PLUGIN_SAMPLES, type PluginSamples, sampleItemRows } from "../../plugins/samples.js";
import type { Assets } from "../../ports/assets.js";
import { insertAuditRow } from "../audit/audit.repo.js";
import { auditRow } from "../audit/audit.service.js";
import { liveItemEntries } from "../items/items.search.js";
import { loadStoredSettings } from "../settings/settings.load.js";
import { cacheSettings, getSettings } from "../settings/settings.service.js";
import { emitSiteChanged, requireHumanPermission } from "../site-changed.js";
import type { StartSamples } from "../site-setup/site-setup.service.js";
import type { SampleSites } from "./sample.js";
import { withPluginContent } from "./sample-plugins.js";
import { type PhotoUpload, putPhotos, samplePhotos } from "./sandbox.photos.js";
import {
  findSandbox,
  type SampleLoad,
  sampleMediaKeys,
  siteHasContent,
  startBatch,
  stopBatch,
  switchBatch,
} from "./sandbox.repo.js";
import { sampleRows } from "./sandbox.rows.js";

// The sandbox: a site with no content tries a sample site, then turns it off. Owner only, never the
// AI. While it is on, real content is refused (`assertNoSandbox`). The content is passed in
// (`SampleSource`, ADR 0071). Photos are stored before the batch; the files of a failed batch, or of
// the sample being replaced or turned off, are deleted after it.

/** Where the samples come from: the sample sites, and the static files that hold their photos. */
export type SampleSource = { sites: SampleSites; files: Assets };

const view = (preset: PresetId | null, canStart: boolean): SandboxView => ({
  active: preset !== null,
  preset,
  canStart,
  presets: PresetIdSchema.options,
});
const changed = () => new AppError("conflict", "The site changed meanwhile: reload and try again");

function requireOwner(actor: Actor): void {
  requireHumanPermission(actor, "settings:manage");
  if (actor.role !== "owner") throw new AppError("forbidden", "Only the site owner can use the sample site");
}

export async function getSandbox(deps: Deps, actor: Actor): Promise<SandboxView> {
  requirePermission(actor, "settings:manage");
  const state = await findSandbox(deps.db);
  if (state) return view(state.preset as PresetId, false);
  return view(null, !(await siteHasContent(deps.db)));
}

/**
 * Loads a sample site, with the sample items, pages and posts of the plugins that are on (`pluginSamples`). Only on a
 * site with no content.
 */
export async function startSandbox(
  deps: Deps,
  actor: Actor,
  preset: PresetId,
  source: SampleSource,
  plugins: PluginSamples = NO_PLUGIN_SAMPLES,
) {
  requireOwner(actor);
  if (await findSandbox(deps.db)) throw new AppError("conflict", "A sample site is already on");
  if (await siteHasContent(deps.db)) {
    throw new AppError("conflict", "A sample site is only for a site with no content yet");
  }
  const prepared = await prepare(deps, actor, preset, source, plugins);
  await putAndBatch(deps, prepared, (load) => startBatch(deps.db, load, audit(deps, actor, "start", preset)));
  await done(deps, actor);
  return view(preset, false);
}

/** The sample of each site type the first setup offers. */
const PRESET_OF: Record<SiteType, PresetId> = { blog: "personal", company: "company" };

/** The sample starter for `setupSite`: loads the site type's sample and the plugins' samples, from `source`. */
export const sampleStarter =
  (source: SampleSource, plugins: PluginSamples = NO_PLUGIN_SAMPLES): StartSamples =>
  async (deps, actor, type) => {
    await startSandbox(deps, actor, PRESET_OF[type], source, plugins);
  };

/** Replaces the sample with another template's sample (and the plugins' samples again). */
export async function switchSandbox(
  deps: Deps,
  actor: Actor,
  preset: PresetId,
  source: SampleSource,
  plugins: PluginSamples = NO_PLUGIN_SAMPLES,
) {
  requireOwner(actor);
  const state = await findSandbox(deps.db);
  if (!state) throw new AppError("conflict", "No sample site is on");
  const prepared = await prepare(deps, actor, preset, source, plugins);
  const old = await sampleMediaKeys(deps.db, state.media);
  await putAndBatch(deps, prepared, (load) =>
    switchBatch(deps.db, load, audit(deps, actor, "switch", preset)),
  );
  await deleteFiles(deps, old);
  await done(deps, actor);
  return view(preset, false);
}

/** Deletes all sample data: the site is empty and ready for real content. */
export async function stopSandbox(deps: Deps, actor: Actor): Promise<SandboxView> {
  requireOwner(actor);
  const state = await findSandbox(deps.db);
  if (!state) throw new AppError("conflict", "No sample site is on");
  const old = await sampleMediaKeys(deps.db, state.media);
  if (!(await stopBatch(deps.db, audit(deps, actor, "stop", state.preset)))) throw changed();
  await deleteFiles(deps, old);
  await done(deps, actor);
  return view(null, !(await siteHasContent(deps.db)));
}

type Prepared = { load: SampleLoad; uploads: PhotoUpload[] };

/** The sample's rows, photos and brand, built in memory (reads the photo files; no writes). */
async function prepare(
  deps: Deps,
  actor: Actor,
  preset: PresetId,
  source: SampleSource,
  plugins: PluginSamples,
): Promise<Prepared> {
  // The route checks the input too; a caller that skipped it gets a plain refusal, not a crash.
  if (!Object.hasOwn(source.sites, preset))
    throw new AppError("validation", "There is no sample for this template");
  const sample = withPluginContent(source.sites[preset], plugins);
  const { settings } = await getSettings(deps);
  const now = deps.clock.now();
  const base = { locales: settings.locales, newId: () => deps.ids.newId(), now };
  const photos = await samplePhotos(source.files, sample.photos, { ...base, userId: actor.userId });
  if (photos.missing.size > 0) deps.log.warn("sandbox.photos_missing", { count: photos.missing.size });
  const context = { ...base, defaultLocale: settings.defaultLocale, authorId: actor.userId };
  const at = {
    ...base,
    defaultLocale: settings.defaultLocale,
    userId: actor.userId,
    mediaIds: photos.ids,
  };
  const { rows: items, ids: itemIds } = sampleItemRows(plugins.items, at);
  const rows = sampleRows(sample, {
    ...context,
    mediaIds: photos.ids,
    missingPhotos: photos.missing,
    itemIds,
  });
  const profile = BusinessProfileSchema.parse({
    texts: settings.locales.map((locale) => ({ locale, ...sample.business[locale] })),
  });
  const state = { preset, startedAt: now, media: photos.rows.media.map((m) => m.id) };
  const brand = BrandSchema.parse(sample.brand);
  const itemIndex = liveItemEntries(
    plugins.items.map((set) => set.type),
    items,
    settings.locales,
  );
  return {
    load: { rows, photos: photos.rows, brand, profile, state, userId: actor.userId, items, itemIndex },
    uploads: photos.uploads,
  };
}

/** Photos first, then the batch; a failed put or a refused batch takes its photos back out of storage. */
async function putAndBatch(
  deps: Deps,
  { load, uploads }: Prepared,
  batch: (load: SampleLoad) => Promise<boolean>,
) {
  const keys = uploads.map((u) => u.key);
  try {
    await putPhotos(deps.storage, uploads);
  } catch (e) {
    await deleteFiles(deps, keys);
    throw e;
  }
  if (await batch(load)) return;
  await deleteFiles(deps, keys);
  throw changed();
}

/** The batch already decided: a file left behind costs a little storage, never a failed request. */
async function deleteFiles(deps: Deps, keys: string[]): Promise<void> {
  try {
    await deps.storage.delete(keys);
  } catch (e) {
    deps.log.warn("sandbox.delete_failed", { count: keys.length, error: String(e) });
  }
}

const audit = (deps: Deps, actor: Actor, verb: string, preset: string) =>
  insertAuditRow(
    deps.db,
    auditRow(deps, actor, { action: `sandbox.${verb}`, targetType: "site", meta: { preset } }),
  );

/** The brand row changed: the cache gets the stored settings; the live site changed. */
async function done(deps: Deps, actor: Actor): Promise<void> {
  await cacheSettings(deps, await loadStoredSettings(deps));
  await emitSiteChanged(deps, "content", actor);
}
