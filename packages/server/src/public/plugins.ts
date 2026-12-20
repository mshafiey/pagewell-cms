import {
  AppError,
  findPlugin,
  matchRoute,
  PLUGIN_FORM_MAX_BYTES,
  type PluginRegistry,
} from "@pagewell/core/public";
import { Hono } from "hono";
import type { PublicEnv } from "../env.js";
import { pluginRoutePath } from "../internal/plugin-path.js";
import { apiRules, checkSender, tooLarge } from "./api.js";

const notFound = () => new AppError("not_found", "Not found");

/** The JSON body, within the form's own cap (the route's cap is the largest any form may have). */
async function readBody(text: string, maxBytes: number): Promise<unknown> {
  if (new TextEncoder().encode(text).length > maxBytes) {
    throw new AppError("payload_too_large", "Request body too large");
  }
  try {
    return JSON.parse(text);
  } catch {
    throw new AppError("validation", "Invalid JSON");
  }
}

/**
 * `/api/public/plugins/<id><path>`: plugin reads for visitors, with the public API's rules (GET only, the
 * public rate limit, short caching of good answers). A route reads published items only; `null` is a 404.
 * A plugin's visitor forms take POST at `/<id>/forms/<name>` with the core form guards.
 */
export function pluginPublicRoutes(registry: PluginRegistry): Hono<PublicEnv> {
  return new Hono<PublicEnv>()
    .use("*", apiRules)
    .post("/:id/forms/:name", tooLarge(PLUGIN_FORM_MAX_BYTES), async (c) => {
      const plugin = findPlugin(registry, c.req.param("id"));
      const path = plugin && pluginRoutePath(c.req.url, "/api/public/plugins", plugin.id);
      const form = path && plugin.publicForms.find((f) => path === `/forms/${f.name}`);
      if (!form) throw notFound();
      const body = await readBody(await c.req.text(), form.maxBytes);
      const human = (token: string) => checkSender(c, token);
      await form.submit({ body, deps: c.get("deps"), human });
      return c.json({ ok: true }, 201);
    })
    .get("/:id/*", async (c) => {
      const plugin = findPlugin(registry, c.req.param("id"));
      const path = plugin && pluginRoutePath(c.req.url, "/api/public/plugins", plugin.id);
      const found = plugin && path && matchRoute(plugin.publicRoutes, "GET", path);
      if (!found) throw notFound();
      const query = new URL(c.req.url).searchParams;
      const answer = await found.route.run({ params: found.params, query, deps: c.get("deps") });
      if (answer === null) throw notFound();
      return c.json(answer);
    });
}
