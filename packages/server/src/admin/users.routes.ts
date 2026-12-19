import {
  changeDisplayName,
  changeUserRole,
  deactivateUser,
  inviteUser,
  issueInviteLink,
  listUsers,
  reactivateUser,
  resetTwoFactor,
} from "@pagewell/core";
import {
  ChangeDisplayNameInputSchema,
  ChangeUserRoleInputSchema,
  CreateUserInputSchema,
  IdParamSchema,
  PaginationQuerySchema,
} from "@pagewell/schemas";
import { Hono } from "hono";
import type { ServerEnv } from "../env.js";
import { notifyAccount } from "../internal/notify.js";
import { enforceLimit } from "../internal/rate-limit.js";
import { requireSession } from "../internal/session.js";
import { validate } from "../internal/validate.js";

// People. The services check `users:manage` and the role-rank rules.
export const usersRoutes: Hono<ServerEnv> = new Hono<ServerEnv>()
  .use(requireSession)
  .get("/", validate("query", PaginationQuerySchema), async (c) => {
    return c.json(await listUsers(c.get("deps"), c.get("actor"), c.req.valid("query")));
  })
  // The invite link sets the first password. It is returned to the inviter to pass on (many people
  // have no email) and also emailed when the user has an address.
  .post("/", validate("json", CreateUserInputSchema), async (c) => {
    const deps = c.get("deps");
    const user = await inviteUser(deps, c.get("actor"), c.req.valid("json"));
    const invite = await issueInviteLink(deps, c.get("actor"), c.env.platform.email, user.id);
    return c.json(
      { user, invite: { url: invite.url, expiresAt: invite.expiresAt, emailed: invite.emailed } },
      201,
    );
  })
  .post("/:id/invite", validate("param", IdParamSchema), async (c) => {
    await enforceLimit(c, "account", `invite:${c.get("actor").userId}`);
    const deps = c.get("deps");
    const invite = await issueInviteLink(deps, c.get("actor"), c.env.platform.email, c.req.valid("param").id);
    return c.json({ url: invite.url, expiresAt: invite.expiresAt, emailed: invite.emailed });
  })
  // Own name for everybody, anybody's for an owner (the service decides).
  .put(
    "/:id/name",
    validate("param", IdParamSchema),
    validate("json", ChangeDisplayNameInputSchema),
    async (c) => {
      // A rename makes every cached public page stale: a few per minute per person is plenty.
      await enforceLimit(c, "account", `name:${c.get("actor").userId}`);
      await changeDisplayName(
        c.get("deps"),
        c.get("actor"),
        c.req.valid("param").id,
        c.req.valid("json").displayName,
      );
      return c.body(null, 204);
    },
  )
  .put(
    "/:id/role",
    validate("param", IdParamSchema),
    validate("json", ChangeUserRoleInputSchema),
    async (c) => {
      await changeUserRole(c.get("deps"), c.get("actor"), c.req.valid("param").id, c.req.valid("json").role);
      return c.body(null, 204);
    },
  )
  .post("/:id/deactivate", validate("param", IdParamSchema), async (c) => {
    await deactivateUser(c.get("deps"), c.get("actor"), c.req.valid("param").id);
    return c.body(null, 204);
  })
  .post("/:id/reactivate", validate("param", IdParamSchema), async (c) => {
    await reactivateUser(c.get("deps"), c.get("actor"), c.req.valid("param").id);
    return c.body(null, 204);
  })
  // Lost phone or key: owner only, never another owner; the person gets an email notice.
  .post("/:id/reset-2fa", validate("param", IdParamSchema), async (c) => {
    const { email, changed } = await resetTwoFactor(c.get("deps"), c.get("actor"), c.req.valid("param").id);
    if (changed) notifyAccount(c, "two-factor-reset", email);
    return c.body(null, 204);
  });
