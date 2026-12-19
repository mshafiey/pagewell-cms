import { getSettings, listAudit, updateSettings } from "@pagewell/core";
import { AuditListQuerySchema, SettingsRouteInputSchema } from "@pagewell/schemas";
import { Hono } from "hono";
import type { ServerEnv } from "../env.js";
import { requireSession } from "../internal/session.js";
import { validate } from "../internal/validate.js";

// Any signed-in person may read the settings (the admin needs the languages and the theme);
// the service checks `settings:manage` on a change.
export const settingsRoutes: Hono<ServerEnv> = new Hono<ServerEnv>()
  .use(requireSession)
  .get("/", async (c) => c.json(await getSettings(c.get("deps"))))
  .put("/", validate("json", SettingsRouteInputSchema), async (c) => {
    return c.json(await updateSettings(c.get("deps"), c.get("actor"), c.req.valid("json")));
  });

// The service checks `audit:read`.
export const auditRoutes: Hono<ServerEnv> = new Hono<ServerEnv>()
  .use(requireSession)
  .get("/", validate("query", AuditListQuerySchema), async (c) => {
    return c.json(await listAudit(c.get("deps"), c.get("actor"), c.req.valid("query")));
  });
