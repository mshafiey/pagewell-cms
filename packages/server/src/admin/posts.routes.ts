import {
  countPages,
  countPosts,
  createPage,
  createPost,
  deleteForever,
  emptyTrash,
  ensureFrontPage,
  getPage,
  getPost,
  listPageRevisions,
  listPages,
  listPostRevisions,
  listPosts,
  readPostPluginFields,
  restorePage,
  restorePageRevision,
  restorePost,
  restorePostRevision,
  savePostPluginFields,
  setHomePage,
  transitionPage,
  transitionPost,
  trashPage,
  trashPost,
  updatePost,
} from "@pagewell/core";
import {
  BaseRevisionSchema,
  CreatePageInputSchema,
  CreatePostInputSchema,
  IdParamSchema,
  PageListQuerySchema,
  PostListQuerySchema,
  PostPluginFieldsBodySchema,
  PostPluginFieldsParamSchema,
  PostTransitionInputSchema,
  RevisionParamSchema,
  UpdatePostBodySchema,
} from "@pagewell/schemas";
import { Hono } from "hono";
import type { ServerEnv } from "../env.js";
import { requireSession } from "../internal/session.js";
import { validate } from "../internal/validate.js";
import { keepReadsOf } from "../public/cache.js";
import { siteOriginOf } from "../public/context.js";

const id = validate("param", IdParamSchema);
const revision = validate("param", RevisionParamSchema);
const transition = validate("json", PostTransitionInputSchema);
const pluginFields = validate("param", PostPluginFieldsParamSchema);

// Posts. The services check permissions, ownership and the workflow rules.
export const postsRoutes: Hono<ServerEnv> = new Hono<ServerEnv>()
  .use(requireSession)
  .get("/", validate("query", PostListQuerySchema), async (c) =>
    c.json(await listPosts(c.get("deps"), c.get("actor"), c.req.valid("query"))),
  )
  .get("/counts", async (c) => {
    const [deps, { platform }] = [c.get("deps"), c.env];
    const keep = keepReadsOf({ platform, deps }, siteOriginOf(undefined, platform.config));
    return c.json(await countPosts(deps, c.get("actor"), keep));
  })
  .post("/", validate("json", CreatePostInputSchema), async (c) =>
    c.json(await createPost(c.get("deps"), c.get("actor"), c.req.valid("json")), 201),
  )
  // "/trash" stands before "/:id": the end of the trash, people only.
  .delete("/trash", async (c) => c.json(await emptyTrash(c.get("deps"), c.get("actor"), "post")))
  .get("/:id", id, async (c) => c.json(await getPost(c.get("deps"), c.get("actor"), c.req.valid("param").id)))
  .put("/:id", id, validate("json", UpdatePostBodySchema), async (c) => {
    const { baseRevision, ...input } = c.req.valid("json");
    const post = await updatePost(
      c.get("deps"),
      c.get("actor"),
      c.req.valid("param").id,
      input,
      baseRevision,
    );
    return c.json(post);
  })
  .post("/:id/transition", id, transition, async (c) =>
    c.json(await transitionPost(c.get("deps"), c.get("actor"), c.req.valid("param").id, c.req.valid("json"))),
  )
  .post("/:id/trash", id, async (c) => {
    await trashPost(c.get("deps"), c.get("actor"), c.req.valid("param").id);
    return c.body(null, 204);
  })
  .post("/:id/restore", id, async (c) => {
    await restorePost(c.get("deps"), c.get("actor"), c.req.valid("param").id);
    return c.body(null, 204);
  })
  .delete("/:id", id, async (c) => {
    await deleteForever(c.get("deps"), c.get("actor"), "post", c.req.valid("param").id);
    return c.body(null, 204);
  })
  .get("/:id/revisions", id, async (c) =>
    c.json(await listPostRevisions(c.get("deps"), c.get("actor"), c.req.valid("param").id)),
  )
  .post("/:id/revisions/:revisionId/restore", revision, validate("query", BaseRevisionSchema), async (c) => {
    const { id, revisionId } = c.req.valid("param");
    const { baseRevision } = c.req.valid("query");
    return c.json(await restorePostRevision(c.get("deps"), c.get("actor"), id, revisionId, baseRevision));
  })
  // Plugin fields (people only to save): the plugin's schema checks the body in the service.
  .get("/:id/plugin-fields", id, async (c) =>
    c.json(await readPostPluginFields(c.get("deps"), c.get("actor"), c.req.valid("param").id)),
  )
  .put(
    "/:id/plugin-fields/:plugin",
    pluginFields,
    validate("query", BaseRevisionSchema),
    validate("json", PostPluginFieldsBodySchema),
    async (c) => {
      const { id, plugin } = c.req.valid("param");
      const { baseRevision } = c.req.valid("query");
      const body = c.req.valid("json");
      return c.json(
        await savePostPluginFields(c.get("deps"), c.get("actor"), id, plugin, body, baseRevision),
      );
    },
  );

// Pages: list, make, read, review, the home page, trash and history. A page's sections and words are
// changed in the site preview (`/api/admin/site-draft`), so there is no plain update here.
export const pagesRoutes: Hono<ServerEnv> = new Hono<ServerEnv>()
  .use(requireSession)
  .get("/", validate("query", PageListQuerySchema), async (c) =>
    c.json(await listPages(c.get("deps"), c.get("actor"), c.req.valid("query"))),
  )
  .get("/counts", async (c) => c.json(await countPages(c.get("deps"), c.get("actor"))))
  .post("/", validate("json", CreatePageInputSchema), async (c) =>
    c.json(await createPage(c.get("deps"), c.get("actor"), c.req.valid("json")), 201),
  )
  .delete("/trash", async (c) => c.json(await emptyTrash(c.get("deps"), c.get("actor"), "page")))
  .get("/:id", id, async (c) => c.json(await getPage(c.get("deps"), c.get("actor"), c.req.valid("param").id)))
  .post("/:id/transition", id, transition, async (c) =>
    c.json(await transitionPage(c.get("deps"), c.get("actor"), c.req.valid("param").id, c.req.valid("json"))),
  )
  // The front page of a site without one, for the first section in "Edit my website".
  .post("/home", async (c) => c.json(await ensureFrontPage(c.get("deps"), c.get("actor"))))
  .post("/:id/home", id, async (c) => {
    await setHomePage(c.get("deps"), c.get("actor"), c.req.valid("param").id);
    return c.body(null, 204);
  })
  .post("/:id/trash", id, async (c) => {
    await trashPage(c.get("deps"), c.get("actor"), c.req.valid("param").id);
    return c.body(null, 204);
  })
  .post("/:id/restore", id, async (c) => {
    await restorePage(c.get("deps"), c.get("actor"), c.req.valid("param").id);
    return c.body(null, 204);
  })
  .delete("/:id", id, async (c) => {
    await deleteForever(c.get("deps"), c.get("actor"), "page", c.req.valid("param").id);
    return c.body(null, 204);
  })
  .get("/:id/revisions", id, async (c) =>
    c.json(await listPageRevisions(c.get("deps"), c.get("actor"), c.req.valid("param").id)),
  )
  .post("/:id/revisions/:revisionId/restore", revision, validate("query", BaseRevisionSchema), async (c) => {
    const { id, revisionId } = c.req.valid("param");
    const { baseRevision } = c.req.valid("query");
    return c.json(await restorePageRevision(c.get("deps"), c.get("actor"), id, revisionId, baseRevision));
  });
