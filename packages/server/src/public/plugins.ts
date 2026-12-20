import {
  AppError,
  type FormBody,
  findPlugin,
  type InstalledPublicForm,
  matchRoute,
  type PluginRegistry,
} from "@pagewell/core/public";
import { Hono } from "hono";
import type { PublicEnv } from "../env.js";
import { pluginRoutePath } from "../internal/plugin-path.js";
import { apiRules, checkSender } from "./api.js";

const notFound = () => new AppError("not_found", "Not found");

const tooLargeError = () => new AppError("payload_too_large", "Request body too large");

/** The body's bytes, read no further than `maxBytes`, so a large body costs no more memory than the cap. */
async function cappedBytes(request: Request, maxBytes: number): Promise<Uint8Array<ArrayBuffer>> {
  if (Number(request.headers.get("content-length") ?? 0) > maxBytes) throw tooLargeError();
  const reader = request.body?.getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  for (let part = await reader?.read(); part && !part.done; part = await reader?.read()) {
    size += part.value.byteLength;
    if (size > maxBytes) {
      await reader?.cancel();
      throw tooLargeError();
    }
    parts.push(part.value);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.byteLength;
  }
  return out;
}

const parseJson = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    throw new AppError("validation", "Invalid JSON");
  }
};

/** Room for the multipart boundaries and part headers around the JSON and the photos. */
const MULTIPART_ROOM = 16 * 1024;

/**
 * A form with photos takes `multipart/form-data`: `payload` (the JSON body) and `photo` files (ADR 0051).
 * The cap is the form's JSON cap plus its photos' bytes, read before parsing.
 */
async function readMultipart(request: Request, form: InstalledPublicForm): Promise<FormBody> {
  if (!form.photos) throw new AppError("validation", "This form takes JSON only");
  const bytes = await cappedBytes(request, form.maxBytes + form.photos.maxBytes + MULTIPART_ROOM);
  const type = request.headers.get("content-type") ?? "";
  let data: FormData;
  try {
    data = await new Response(bytes, { headers: { "content-type": type } }).formData();
  } catch {
    throw new AppError("validation", "Invalid form data");
  }
  const payload = data.get("payload");
  if (typeof payload !== "string" || payload.length > form.maxBytes)
    throw new AppError("validation", "Invalid input");
  const files = data.getAll("photo").filter((f): f is File => typeof f !== "string");
  return { json: parseJson(payload), files: await Promise.all(files.map((f) => f.arrayBuffer())) };
}

/** The body within the form's own cap. Called by the form only once it is open (ADR 0043). */
async function readBody(request: Request, form: InstalledPublicForm): Promise<FormBody> {
  const type = request.headers.get("content-type") ?? "";
  if (/^multipart\/form-data\b/i.test(type)) return readMultipart(request, form);
  const text = new TextDecoder().decode(await cappedBytes(request, form.maxBytes));
  return { json: parseJson(text), files: [] };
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
        const read = () => readBody(c.req.raw, form);
        await form.submit({ readBody: read, deps: c.get("deps"), storage: c.env.platform.storage, human });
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
