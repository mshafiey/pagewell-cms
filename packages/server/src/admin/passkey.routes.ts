import {
  passkeyLoginOptions,
  passkeyLoginVerify,
  passkeyRegisterOptions,
  passkeyRegisterVerify,
  relyingParty,
  removeOwnPasskey,
  userFromTicket,
} from "@pagewell/core";
import {
  PasskeyLoginInputSchema,
  PasskeyRegisterInputSchema,
  RemovePasskeyInputSchema,
  TwoFactorTicketInputSchema,
} from "@pagewell/schemas";
import { Hono } from "hono";
import type { ServerEnv } from "../env.js";
import { factorSession, notifyAccount } from "../internal/notify.js";
import { requireSession, startSession } from "../internal/session.js";
import { validate } from "../internal/validate.js";

// Register acts for the signed-in person (core checks a recent sign-in). Login acts only for the
// person of the second-factor ticket.
export const passkeyRoutes: Hono<ServerEnv> = new Hono<ServerEnv>()
  .post("/register/options", requireSession, async (c) => {
    const deps = c.get("deps");
    return c.json(await passkeyRegisterOptions(deps, relyingParty(deps), c.get("actor"), c.get("session")));
  })
  .post("/register/verify", requireSession, validate("json", PasskeyRegisterInputSchema), async (c) => {
    const deps = c.get("deps");
    const input = c.req.valid("json");
    const result = await passkeyRegisterVerify(
      deps,
      relyingParty(deps),
      c.get("actor"),
      c.get("session"),
      input,
    );
    notifyAccount(c, "sign-in-changed");
    return c.json(result, 201);
  })
  .post("/remove", requireSession, validate("json", RemovePasskeyInputSchema), async (c) => {
    await removeOwnPasskey(c.get("deps"), factorSession(c), c.req.valid("json"));
    notifyAccount(c, "sign-in-changed");
    return c.body(null, 204);
  })
  .post("/login/options", validate("json", TwoFactorTicketInputSchema), async (c) => {
    const deps = c.get("deps");
    const user = await userFromTicket(deps, c.req.valid("json").ticket);
    return c.json(await passkeyLoginOptions(deps, relyingParty(deps), user));
  })
  .post("/login/verify", validate("json", PasskeyLoginInputSchema), async (c) => {
    const deps = c.get("deps");
    const { ticket, ...input } = c.req.valid("json");
    const user = await userFromTicket(deps, ticket);
    await passkeyLoginVerify(deps, relyingParty(deps), user, input);
    const notice = await startSession(c, user.id, "passkey");
    return c.json({ status: "signed_in", userId: user.id, notice });
  });
