import {
  addMediaVariant,
  deleteMedia,
  getMedia,
  getMediaUsage,
  getMediaUses,
  listMedia,
  replaceMediaFile,
  updateMedia,
  uploadMedia,
} from "@pagewell/core";
import {
  IdParamSchema,
  MediaListQuerySchema,
  MediaUploadQuerySchema,
  MediaUsesQuerySchema,
  MediaVariantParamSchema,
  UpdateMediaInputSchema,
} from "@pagewell/schemas";
import { Hono } from "hono";
import type { ServerEnv } from "../env.js";
import { requireSession } from "../internal/session.js";
import { validate } from "../internal/validate.js";

const id = validate("param", IdParamSchema);
const meta = validate("query", MediaUploadQuerySchema);

/** The upload routes: they take the raw file as the body, so the app gives them the media size cap. */
export const UPLOAD_PATH = /^\/api\/admin\/media(\/[^/]+\/(file|variants\/[^/]+))?$/;

// The media library. An upload sends the file's bytes as the body (no multipart: less CPU) and its
// details as `?meta=<JSON>`. The service checks the bytes, the type and the quota.
export const mediaRoutes: Hono<ServerEnv> = new Hono<ServerEnv>()
  .use(requireSession)
  .get("/", validate("query", MediaListQuerySchema), async (c) =>
    c.json(await listMedia(c.get("deps"), c.get("actor"), c.req.valid("query"))),
  )
  .post("/", meta, async (c) => {
    const body = await c.req.arrayBuffer();
    return c.json(await uploadMedia(c.get("deps"), c.get("actor"), c.req.valid("query").meta, body), 201);
  })
  .get("/uses", validate("query", MediaUsesQuerySchema), async (c) =>
    c.json(await getMediaUses(c.get("deps"), c.get("actor"), c.req.valid("query").ids)),
  )
  .get("/:id", id, async (c) =>
    c.json(await getMedia(c.get("deps"), c.get("actor"), c.req.valid("param").id)),
  )
  .get("/:id/usage", id, async (c) =>
    c.json(await getMediaUsage(c.get("deps"), c.get("actor"), c.req.valid("param").id)),
  )
  .put("/:id", id, validate("json", UpdateMediaInputSchema), async (c) =>
    c.json(await updateMedia(c.get("deps"), c.get("actor"), c.req.valid("param").id, c.req.valid("json"))),
  )
  // A new version of the file under the same id; body and `?meta=` as for an upload.
  .put("/:id/file", id, meta, async (c) => {
    const body = await c.req.arrayBuffer();
    const { id } = c.req.valid("param");
    return c.json(await replaceMediaFile(c.get("deps"), c.get("actor"), id, c.req.valid("query").meta, body));
  })
  .put("/:id/variants/:width", validate("param", MediaVariantParamSchema), async (c) => {
    const { id, width } = c.req.valid("param");
    return c.json(await addMediaVariant(c.get("deps"), c.get("actor"), id, width, await c.req.arrayBuffer()));
  })
  .delete("/:id", id, async (c) => {
    await deleteMedia(c.get("deps"), c.get("actor"), c.req.valid("param").id);
    return c.body(null, 204);
  });
