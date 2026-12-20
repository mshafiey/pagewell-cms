import { createPreviewLink, listPreviewLinks, revokePreviewLink } from "@pagewell/core";
import { CreatePreviewLinkInputSchema, IdParamSchema, PreviewLinkListQuerySchema } from "@pagewell/schemas";
import { Hono } from "hono";
import type { ServerEnv } from "../env.js";
import { requireSession } from "../internal/session.js";
import { validate } from "../internal/validate.js";

// Guest preview links of one draft (ADR 0041). Signed-in people only; the service checks edit rights and
// refuses the AI. The secret is in the create answer only.
export const previewLinksRoutes: Hono<ServerEnv> = new Hono<ServerEnv>()
  .use(requireSession)
  .get("/", validate("query", PreviewLinkListQuerySchema), async (c) =>
    c.json(await listPreviewLinks(c.get("deps"), c.get("actor"), c.req.valid("query"))),
  )
  .post("/", validate("json", CreatePreviewLinkInputSchema), async (c) => {
    c.header("cache-control", "no-store");
    return c.json(await createPreviewLink(c.get("deps"), c.get("actor"), c.req.valid("json")), 201);
  })
  .delete("/:id", validate("param", IdParamSchema), async (c) => {
    await revokePreviewLink(c.get("deps"), c.get("actor"), c.req.valid("param").id);
    return c.json({ ok: true });
  });
