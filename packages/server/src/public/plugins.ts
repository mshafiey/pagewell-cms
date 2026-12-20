import { AppError, findPlugin, matchRoute, type PluginRegistry } from "@pagewell/core/public";
import { Hono } from "hono";
import type { PublicEnv } from "../env.js";
import { apiRules } from "./api.js";

const notFound = () => new AppError("not_found", "Not found");

/**
 * `/api/public/plugins/<id><path>`: plugin reads for visitors, with the public API's rules (GET only, the
 * public rate limit, short caching of good answers). A route reads published items only; `null` is a 404.
 */
export function pluginPublicRoutes(registry: PluginRegistry): Hono<PublicEnv> {
  return new Hono<PublicEnv>().use("*", apiRules).get("/:id/*", async (c) => {
    const plugin = findPlugin(registry, c.req.param("id"));
    if (!plugin) throw notFound();
    const path = c.req.path.slice(`/api/public/plugins/${plugin.id}`.length);
    const found = matchRoute(plugin.publicRoutes, "GET", path);
    if (!found) throw notFound();
    const query = new URL(c.req.url).searchParams;
    const answer = await found.route.run({ params: found.params, query, deps: c.get("deps") });
    if (answer === null) throw notFound();
    return c.json(answer);
  });
}
