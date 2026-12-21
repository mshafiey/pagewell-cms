import { createPreviewLink, listGuestAnswers, listPreviewLinks, revokePreviewLink } from "@pagewell/core";
import type { PluginRegistry } from "@pagewell/core/plugins";
import { CreatePreviewLinkInputSchema, IdParamSchema, PreviewLinkListQuerySchema } from "@pagewell/schemas";
import { Hono } from "hono";
import type { ServerEnv } from "../env.js";
import { requireSession } from "../internal/session.js";
import { validate } from "../internal/validate.js";

// Guest preview links of one draft (ADR 0041). Signed-in people only; the service checks edit rights and
// refuses the AI. The secret is in the create answer only. `plugins`: their item types with a page can
// be shared too. `/answers`: what guests answered through answer links (ADR 0061).
export const previewLinksRoutes = (plugins: PluginRegistry): Hono<ServerEnv> =>
  new Hono<ServerEnv>()
    .use(requireSession)
    .get("/", validate("query", PreviewLinkListQuerySchema), async (c) =>
      c.json(await listPreviewLinks(c.get("deps"), c.get("actor"), c.req.valid("query"), plugins)),
    )
    .get("/answers", validate("query", PreviewLinkListQuerySchema), async (c) =>
      c.json(await listGuestAnswers(c.get("deps"), c.get("actor"), c.req.valid("query"), plugins)),
    )
    .post("/", validate("json", CreatePreviewLinkInputSchema), async (c) => {
      c.header("cache-control", "no-store");
      const made = await createPreviewLink(c.get("deps"), c.get("actor"), c.req.valid("json"), plugins);
      return c.json(made, 201);
    })
    .delete("/:id", validate("param", IdParamSchema), async (c) => {
      await revokePreviewLink(c.get("deps"), c.get("actor"), c.req.valid("param").id, plugins);
      return c.json({ ok: true });
    });
