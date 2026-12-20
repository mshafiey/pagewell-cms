import { AppError, findPlugin, matchRoute, type PluginRegistry } from "@pagewell/core/public";
import { Hono } from "hono";
import type { PublicEnv } from "../env.js";
import { pluginRoutePath } from "../internal/plugin-path.js";
import { apiRules, checkSender } from "./api.js";

const notFound = () => new AppError("not_found", "Not found");

const tooLargeError = () => new AppError("payload_too_large", "Request body too large");

/** The body as text, read no further than `maxBytes`, so a large body costs no more memory than the cap. */
async function cappedText(request: Request, maxBytes: number): Promise<string> {
  if (Number(request.headers.get("content-length") ?? 0) > maxBytes) throw tooLargeError();
  const reader = request.body?.getReader();
  const decoder = new TextDecoder();
  let text = "";
  let size = 0;
  for (let part = await reader?.read(); part && !part.done; part = await reader?.read()) {
    size += part.value.byteLength;
    if (size > maxBytes) {
      await reader?.cancel();
      throw tooLargeError();
    }
    text += decoder.decode(part.value, { stream: true });
  }
  return text + decoder.decode();
}

/** The JSON body within the form's own cap. Called by the form only once it is open (ADR 0043). */
async function readBody(request: Request, maxBytes: number): Promise<unknown> {
  const text = await cappedText(request, maxBytes);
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
  return (
    new Hono<PublicEnv>()
      .use("*", apiRules)
      // No route-wide size cap: a closed form must answer 404 whatever the body (ADR 0043).
      .post("/:id/forms/:name", async (c) => {
        const plugin = findPlugin(registry, c.req.param("id"));
        const path = plugin && pluginRoutePath(c.req.url, "/api/public/plugins", plugin.id);
        const form = path && plugin.publicForms.find((f) => path === `/forms/${f.name}`);
        if (!form) throw notFound();
        const human = (token: string) => checkSender(c, token);
        const read = () => readBody(c.req.raw, form.maxBytes);
        await form.submit({ readBody: read, deps: c.get("deps"), human });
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
      })
  );
}
