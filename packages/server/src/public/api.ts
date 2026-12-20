import {
  AppError,
  listPublicPosts,
  lookupRedirect,
  requireHuman,
  searchContent,
  submitContact,
  submitNewsletter,
} from "@pagewell/core/public";
import {
  ContactSubmitSchema,
  NewsletterSubmitSchema,
  PublicPostsQuerySchema,
  PublicRedirectQuerySchema,
  PublicSearchQuerySchema,
} from "@pagewell/schemas";
import { type Context, Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { createMiddleware } from "hono/factory";
import type { PublicEnv } from "../env.js";
import { clientIp, enforceLimit } from "../internal/rate-limit.js";
import { validate } from "../internal/validate.js";

// The public JSON API at `/api/public`: published rows to read, and the two visitor forms.

/** Public reads may be kept by the browser and shared caches for a few minutes. */
const CACHE = "public, max-age=60, s-maxage=300";
const FORMS = new Set(["/api/public/contact", "/api/public/newsletter"]);
const CONTACT_MAX_BYTES = 8 * 1024;
const NEWSLETTER_MAX_BYTES = 4 * 1024;
/** A plugin's visitor form (`forms.public`): the only other POST of the public API. */
const PLUGIN_FORM = /^\/api\/public\/plugins\/[a-z0-9-]+\/forms\/[a-z][a-z0-9-]*$/;

export const tooLarge = (maxSize: number) =>
  bodyLimit({
    maxSize,
    onError: () => {
      throw new AppError("payload_too_large", "Request body too large");
    },
  });

/** GET and HEAD everywhere, POST only on the forms (core and plugin); one count on the public limit before any query. */
export const apiRules = createMiddleware<PublicEnv>(async (c, next) => {
  const isForm = c.req.method === "POST" && (FORMS.has(c.req.path) || PLUGIN_FORM.test(c.req.path));
  if (c.req.method !== "GET" && c.req.method !== "HEAD" && !isForm) {
    const body = { error: { code: "validation", message: "Method not allowed" } };
    return c.json(body, 405, { allow: "GET, HEAD", "cache-control": "no-store" });
  }
  await enforceLimit(c, "public", clientIp(c));
  await next();
  // Only successful reads are kept: errors and form answers stay private.
  c.header("cache-control", c.res.ok && c.req.method !== "POST" ? CACHE : "no-store");
});

/**
 * The checks every visitor write shares: sent from this site's own pages, and the captcha solved on
 * this host. Returns the sender for the hourly limit in core (by a keyed hash of the address).
 */
export async function checkSender(c: Context<PublicEnv>, captchaToken: string) {
  const origin = c.req.header("origin");
  // The configured site, not the `Host` header, which the sender chooses.
  const site = new URL(c.get("siteOrigin"));
  if (origin !== undefined && origin !== site.origin) {
    throw new AppError("forbidden", "Forbidden");
  }
  const ip = c.env.clientIp;
  await requireHuman(c.env.platform.captcha, {
    token: captchaToken,
    hostname: site.hostname,
    ...(ip && { ip }),
  });
  return { ip };
}

export const publicApi: Hono<PublicEnv> = new Hono<PublicEnv>()
  .use("*", apiRules)
  .post("/contact", tooLarge(CONTACT_MAX_BYTES), validate("json", ContactSubmitSchema), async (c) => {
    const input = c.req.valid("json");
    await submitContact(c.get("deps"), input, await checkSender(c, input.captchaToken));
    return c.json({ ok: true }, 201);
  })
  .post(
    "/newsletter",
    tooLarge(NEWSLETTER_MAX_BYTES),
    validate("json", NewsletterSubmitSchema),
    async (c) => {
      const input = c.req.valid("json");
      await submitNewsletter(c.get("deps"), input, await checkSender(c, input.captchaToken));
      return c.json({ ok: true }, 201);
    },
  )
  // Visitors get no internal ids; the id in a hit is for the owner's AI.
  .get("/search", validate("query", PublicSearchQuerySchema), async (c) => {
    const { items, hasMore } = await searchContent(c.get("deps"), c.req.valid("query"));
    return c.json({ items: items.map(({ id: _id, ...hit }) => hit), hasMore });
  })
  .get("/posts", validate("query", PublicPostsQuerySchema), async (c) =>
    c.json(await listPublicPosts(c.get("deps"), c.req.valid("query"))),
  )
  .get("/redirect", validate("query", PublicRedirectQuerySchema), async (c) => {
    const found = await lookupRedirect(c.get("deps"), c.req.valid("query").path);
    if (!found) throw new AppError("not_found", "Not found");
    return c.json(found);
  });
