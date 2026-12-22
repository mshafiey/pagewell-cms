import {
  applySiteDraft,
  changeSite,
  checkWebsite,
  exportSitePart,
  getSandbox,
  getSeoHealth,
  getSettings,
  getSiteDraft,
  getSiteLists,
  getSitePart,
  getTheme,
  goBackToBefore,
  keepMySiteChange,
  redoSiteChange,
  type SampleSource,
  sampleStarter,
  setupSite,
  startSandbox,
  stopSandbox,
  switchSandbox,
  throwAwaySiteChanges,
  undoSiteChange,
} from "@pagewell/core";
import { NO_PLUGIN_SAMPLES, type PluginRegistry, pluginSamples } from "@pagewell/core/plugins";
import { SAMPLES } from "@pagewell/samples";
import {
  ChangeSiteInputSchema,
  ExportPartQuerySchema,
  GoBackInputSchema,
  SandboxInputSchema,
  SitePartInputSchema,
  SitePreviewQuerySchema,
  SiteSetupInputSchema,
  SiteStepInputSchema,
  ThrowAwayInputSchema,
} from "@pagewell/schemas";
import { type Context, Hono } from "hono";
import type { ServerEnv } from "../env.js";
import { requireSession } from "../internal/session.js";
import { validate } from "../internal/validate.js";
import { drawSitePreview } from "../site/preview.js";

const step = validate("json", SiteStepInputSchema);

// The site preview (ADR 0021). The services check the rights: `pages:edit`; apply, keep and go back are for
// people who may also publish pages and change the look.
export const siteDraftRoutes: Hono<ServerEnv> = new Hono<ServerEnv>()
  .use(requireSession)
  .get("/", async (c) => c.json(await getSiteDraft(c.get("deps"), c.get("actor"))))
  .get("/theme", async (c) => c.json(await getTheme(c.get("deps"), c.get("actor"), true)))
  .get("/lists", async (c) => c.json(await getSiteLists(c.get("deps"), c.get("actor"))))
  .get("/check", async (c) => c.json(await checkWebsite(c.get("deps"), c.get("actor"))))
  .get("/preview", validate("query", SitePreviewQuerySchema), async (c) =>
    c.json(await drawSitePreview(c.get("deps"), c.get("actor"), c.req.valid("query"))),
  )
  .get("/part", validate("query", SitePartInputSchema), async (c) =>
    c.json(await getSitePart(c.get("deps"), c.get("actor"), c.req.valid("query").key)),
  )
  .post("/changes", validate("json", ChangeSiteInputSchema), async (c) =>
    c.json(await changeSite(c.get("deps"), c.get("actor"), c.req.valid("json"))),
  )
  .post("/undo", step, async (c) => {
    await undoSiteChange(c.get("deps"), c.get("actor"), c.req.valid("json").step);
    return c.body(null, 204);
  })
  .post("/redo", step, async (c) => {
    await redoSiteChange(c.get("deps"), c.get("actor"), c.req.valid("json").step);
    return c.body(null, 204);
  })
  .post("/throw-away", validate("json", ThrowAwayInputSchema), async (c) => {
    await throwAwaySiteChanges(c.get("deps"), c.get("actor"), c.req.valid("json").key);
    return c.body(null, 204);
  })
  .post("/keep", validate("json", SitePartInputSchema), async (c) => {
    await keepMySiteChange(c.get("deps"), c.get("actor"), c.req.valid("json").key);
    return c.body(null, 204);
  })
  .post("/apply", step, async (c) =>
    c.json(await applySiteDraft(c.get("deps"), c.get("actor"), c.req.valid("json").step)),
  )
  .post("/go-back", validate("json", GoBackInputSchema), async (c) =>
    c.json(await goBackToBefore(c.get("deps"), c.get("actor"), c.req.valid("json").applied)),
  );

const sampleSource = (c: Context<ServerEnv>): SampleSource => ({
  sites: SAMPLES,
  files: c.env.platform.assets,
});

/** The sample items, pages and posts of the plugins that are on, loaded with the sample site. */
async function samplesOf(registry: PluginRegistry, c: Context<ServerEnv>) {
  if (registry.length === 0) return NO_PLUGIN_SAMPLES;
  return pluginSamples(registry, (await getSettings(c.get("deps"))).settings.plugins);
}

// The first setup and the sandbox: the owner only, never the AI.
export const siteSetupRoutes = (registry: PluginRegistry): Hono<ServerEnv> =>
  new Hono<ServerEnv>().use(requireSession).post("/", validate("json", SiteSetupInputSchema), async (c) => {
    const input = c.req.valid("json");
    const plugins = input.samples ? await samplesOf(registry, c) : NO_PLUGIN_SAMPLES;
    await setupSite(c.get("deps"), c.get("actor"), input, sampleStarter(sampleSource(c), plugins));
    return c.body(null, 204);
  });

export const sandboxRoutes = (registry: PluginRegistry): Hono<ServerEnv> =>
  new Hono<ServerEnv>()
    .use(requireSession)
    .get("/", async (c) => c.json(await getSandbox(c.get("deps"), c.get("actor"))))
    .post("/start", validate("json", SandboxInputSchema), async (c) => {
      const { preset } = c.req.valid("json");
      const plugins = await samplesOf(registry, c);
      return c.json(await startSandbox(c.get("deps"), c.get("actor"), preset, sampleSource(c), plugins));
    })
    .post("/switch", validate("json", SandboxInputSchema), async (c) => {
      const { preset } = c.req.valid("json");
      const plugins = await samplesOf(registry, c);
      return c.json(await switchSandbox(c.get("deps"), c.get("actor"), preset, sampleSource(c), plugins));
    })
    .post("/stop", async (c) => c.json(await stopSandbox(c.get("deps"), c.get("actor"))));

// Read-only views: search health and "export all" (one part per request; the admin joins them).
export const seoRoutes: Hono<ServerEnv> = new Hono<ServerEnv>()
  .use(requireSession)
  .get("/health", async (c) => c.json(await getSeoHealth(c.get("deps"), c.get("actor"))));

export const exportRoutes: Hono<ServerEnv> = new Hono<ServerEnv>()
  .use(requireSession)
  .get("/", validate("query", ExportPartQuerySchema), async (c) =>
    c.json(await exportSitePart(c.get("deps"), c.get("actor"), c.req.valid("query").part)),
  );
