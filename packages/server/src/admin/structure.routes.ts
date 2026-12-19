import {
  createCategory,
  createMenu,
  createRedirect,
  createTag,
  deleteRedirect,
  listCategoryTree,
  listMenus,
  listRedirects,
  listTagList,
  removeCategory,
  removeTag,
  updateCategory,
  updateMenu,
  updateRedirect,
  updateTag,
} from "@pagewell/core";
import {
  CreateCategoryInputSchema,
  CreateMenuInputSchema,
  CreateRedirectInputSchema,
  CreateTagInputSchema,
  IdParamSchema,
  PaginationQuerySchema,
  UpdateCategoryInputSchema,
  UpdateMenuInputSchema,
  UpdateRedirectInputSchema,
  UpdateTagInputSchema,
} from "@pagewell/schemas";
import { Hono } from "hono";
import type { ServerEnv } from "../env.js";
import { requireSession } from "../internal/session.js";
import { validate } from "../internal/validate.js";

const id = validate("param", IdParamSchema);

// Categories, tags, menus and redirects. The services check the rights, nesting and loops.
export const categoriesRoutes: Hono<ServerEnv> = new Hono<ServerEnv>()
  .use(requireSession)
  .get("/", async (c) => c.json(await listCategoryTree(c.get("deps"), c.get("actor"))))
  .post("/", validate("json", CreateCategoryInputSchema), async (c) =>
    c.json(await createCategory(c.get("deps"), c.get("actor"), c.req.valid("json")), 201),
  )
  .put("/:id", id, validate("json", UpdateCategoryInputSchema), async (c) =>
    c.json(await updateCategory(c.get("deps"), c.get("actor"), c.req.valid("param").id, c.req.valid("json"))),
  )
  .delete("/:id", id, async (c) => {
    await removeCategory(c.get("deps"), c.get("actor"), c.req.valid("param").id);
    return c.body(null, 204);
  });

export const tagsRoutes: Hono<ServerEnv> = new Hono<ServerEnv>()
  .use(requireSession)
  .get("/", async (c) => c.json(await listTagList(c.get("deps"), c.get("actor"))))
  .post("/", validate("json", CreateTagInputSchema), async (c) =>
    c.json(await createTag(c.get("deps"), c.get("actor"), c.req.valid("json")), 201),
  )
  .put("/:id", id, validate("json", UpdateTagInputSchema), async (c) =>
    c.json(await updateTag(c.get("deps"), c.get("actor"), c.req.valid("param").id, c.req.valid("json"))),
  )
  .delete("/:id", id, async (c) => {
    await removeTag(c.get("deps"), c.get("actor"), c.req.valid("param").id);
    return c.body(null, 204);
  });

export const menusRoutes: Hono<ServerEnv> = new Hono<ServerEnv>()
  .use(requireSession)
  .get("/", async (c) => c.json(await listMenus(c.get("deps"), c.get("actor"))))
  .post("/", validate("json", CreateMenuInputSchema), async (c) =>
    c.json(await createMenu(c.get("deps"), c.get("actor"), c.req.valid("json")), 201),
  )
  .put("/:id", id, validate("json", UpdateMenuInputSchema), async (c) =>
    c.json(await updateMenu(c.get("deps"), c.get("actor"), c.req.valid("param").id, c.req.valid("json"))),
  );

export const redirectsRoutes: Hono<ServerEnv> = new Hono<ServerEnv>()
  .use(requireSession)
  .get("/", validate("query", PaginationQuerySchema), async (c) =>
    c.json(await listRedirects(c.get("deps"), c.get("actor"), c.req.valid("query"))),
  )
  .post("/", validate("json", CreateRedirectInputSchema), async (c) =>
    c.json(await createRedirect(c.get("deps"), c.get("actor"), c.req.valid("json")), 201),
  )
  .put("/:id", id, validate("json", UpdateRedirectInputSchema), async (c) =>
    c.json(await updateRedirect(c.get("deps"), c.get("actor"), c.req.valid("param").id, c.req.valid("json"))),
  )
  .delete("/:id", id, async (c) => {
    await deleteRedirect(c.get("deps"), c.get("actor"), c.req.valid("param").id);
    return c.body(null, 204);
  });
