import {
  getSettings,
  getWebhook,
  listAudit,
  removeWebhook,
  rotateWebhookSecret,
  type SettingsSnapshot,
  setWebhook,
  updateSettings,
} from "@pagewell/core";
import { AuditListQuerySchema, SettingsRouteInputSchema, WebhookInputSchema } from "@pagewell/schemas";
import { Hono } from "hono";
import type { ServerEnv } from "../env.js";
import { requireSession } from "../internal/session.js";
import { validate } from "../internal/validate.js";
import { temporaryThings } from "./temporary.js";

/** Plugin settings are for owners and admins only, through each plugin's own `/settings` route. */
const withoutPluginSettings = ({ version, settings }: SettingsSnapshot) => {
  const { pluginSettings: _, ...rest } = settings;
  return { version, settings: rest };
};

// Any signed-in person may read the settings (the admin needs the languages and the theme);
// the service checks `settings:manage` on a change.
export const settingsRoutes: Hono<ServerEnv> = new Hono<ServerEnv>()
  .use(requireSession)
  .get("/", async (c) => c.json(withoutPluginSettings(await getSettings(c.get("deps")))))
  .get("/temporary", (c) => c.json(temporaryThings(c.get("deps").config, c.get("session").role)))
  .put("/", validate("json", SettingsRouteInputSchema), async (c) => {
    const saved = await updateSettings(c.get("deps"), c.get("actor"), c.req.valid("json"));
    return c.json(withoutPluginSettings(saved));
  });

// The service checks `audit:read`.
export const auditRoutes: Hono<ServerEnv> = new Hono<ServerEnv>()
  .use(requireSession)
  .get("/", validate("query", AuditListQuerySchema), async (c) => {
    return c.json(await listAudit(c.get("deps"), c.get("actor"), c.req.valid("query")));
  });

// The signed webhook (ADR 0063); the services check `settings:manage` and refuse AI clients on a change.
// The secret is in the answer of a set or a rotation only: the person copies it to the receiver then.
export const webhookRoutes: Hono<ServerEnv> = new Hono<ServerEnv>()
  .use(requireSession)
  .get("/", async (c) => c.json({ webhook: await getWebhook(c.get("deps"), c.get("actor")) }))
  .put("/", validate("json", WebhookInputSchema), async (c) =>
    c.json(await setWebhook(c.get("deps"), c.get("actor"), c.req.valid("json").url)),
  )
  .post("/rotate", async (c) => c.json(await rotateWebhookSecret(c.get("deps"), c.get("actor"))))
  .delete("/", async (c) => {
    await removeWebhook(c.get("deps"), c.get("actor"));
    return c.body(null, 204);
  });
