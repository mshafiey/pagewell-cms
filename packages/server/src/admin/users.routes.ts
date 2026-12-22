import {
  changeDisplayName,
  changeUserRole,
  deactivateUser,
  inviteUser,
  issuePasswordLink,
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
import { type Context, Hono } from "hono";
import type { ServerEnv } from "../env.js";
import { notifyAccount } from "../internal/notify.js";
import { enforceLimit } from "../internal/rate-limit.js";
import { requireSession } from "../internal/session.js";
import { validate } from "../internal/validate.js";

/** Each link may send an email: one count per person for new and repeated invites. */
const limitInvites = (c: Context<ServerEnv>) => enforceLimit(c, "account", `invite:${c.get("actor").userId}`);

// People. The services check `users:manage`, the role-rank rules and the recent sign-in.
export const usersRoutes: Hono<ServerEnv> = new Hono<ServerEnv>()
  .use(requireSession)
  .get("/", validate("query", PaginationQuerySchema), async (c) => {
    return c.json(await listUsers(c.get("deps"), c.get("actor"), c.req.valid("query")));
  })
  // The invite link sets the first password. It is returned to the inviter to pass on (many people
  // have no email) and also emailed when the user has an address.
  .post("/", validate("json", CreateUserInputSchema), async (c) => {
    await limitInvites(c);
    const { deps, actor, session } = c.var;
    const user = await inviteUser(deps, actor, session, c.req.valid("json"));
    const invite = await issuePasswordLink(deps, actor, session, c.env.platform.email, user.id);
    return c.json(
      { user, invite: { url: invite.url, expiresAt: invite.expiresAt, emailed: invite.emailed } },
      201,
    );
  })
  // For a person who has signed in this is a new password link, from an owner only (the service decides).
  .post("/:id/invite", validate("param", IdParamSchema), async (c) => {
    await limitInvites(c);
    const { deps, actor, session } = c.var;
    const { id } = c.req.valid("param");
    const invite = await issuePasswordLink(deps, actor, session, c.env.platform.email, id);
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
      const { deps, actor, session } = c.var;
      await changeUserRole(deps, actor, session, c.req.valid("param").id, c.req.valid("json").role);
      return c.body(null, 204);
    },
  )
  .post("/:id/deactivate", validate("param", IdParamSchema), async (c) => {
    await deactivateUser(c.get("deps"), c.get("actor"), c.req.valid("param").id);
    return c.body(null, 204);
  })
  .post("/:id/reactivate", validate("param", IdParamSchema), async (c) => {
    await reactivateUser(c.get("deps"), c.get("actor"), c.get("session"), c.req.valid("param").id);
    return c.body(null, 204);
  })
  // Lost phone or key: owner only, never another owner; the person gets an email notice.
  .post("/:id/reset-2fa", validate("param", IdParamSchema), async (c) => {
    const { deps, actor, session } = c.var;
    const { email, changed } = await resetTwoFactor(deps, actor, session, c.req.valid("param").id);
    if (changed) notifyAccount(c, "two-factor-reset", email);
    return c.body(null, 204);
  });
