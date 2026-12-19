import {
  accountOverview,
  changePassword,
  confirmTotp,
  disableOwnTotp,
  enrollTotp,
  regenerateRecoveryCodes,
  revokeAllGrants,
  revokeAllSessions,
  revokeSession,
  userFromTicket,
  verifyTotpLogin,
} from "@pagewell/core";
import {
  ChangePasswordInputSchema,
  RemoveTotpInputSchema,
  TotpCodeInputSchema,
  TotpLoginInputSchema,
} from "@pagewell/schemas";
import { Hono } from "hono";
import type { ServerEnv } from "../env.js";
import { factorSession, notifyAccount } from "../internal/notify.js";
import { enforceLimit } from "../internal/rate-limit.js";
import { clearSessionCookie, requireSession, startSession } from "../internal/session.js";
import { validate } from "../internal/validate.js";

// The person's own account: session, password, authenticator app and recovery codes. Core checks a
// recent sign-in where a change adds or removes a way in, so no caller can skip that check.
export const accountRoutes: Hono<ServerEnv> = new Hono<ServerEnv>()
  .post("/totp/login", validate("json", TotpLoginInputSchema), async (c) => {
    const { code, ticket } = c.req.valid("json");
    const user = await userFromTicket(c.get("deps"), ticket);
    // Parallel guesses would all pass the lock read: a shared count per person first.
    await enforceLimit(c, "account", `2fa:${user.id}`);
    await verifyTotpLogin(c.get("deps"), user.id, code);
    const notice = await startSession(c, user.id, "totp");
    return c.json({ status: "signed_in", userId: user.id, notice });
  })
  .get("/me", requireSession, (c) => {
    const { userId, username, email, role } = c.get("session");
    return c.json({ userId, username, email, role });
  })
  .get("/account", requireSession, async (c) => {
    const { userId, sessionId } = c.get("session");
    return c.json(await accountOverview(c.get("deps"), userId, sessionId));
  })
  .post("/logout", requireSession, async (c) => {
    await revokeSession(c.get("deps"), c.get("session").sessionId);
    clearSessionCookie(c);
    return c.body(null, 204);
  })
  .post("/logout-all", requireSession, async (c) => {
    // "Everywhere" includes the AI apps acting for this person.
    const apps = await revokeAllGrants(c.get("deps"), c.get("actor"));
    const revoked = await revokeAllSessions(c.get("deps"), c.get("session").userId);
    clearSessionCookie(c);
    return c.json({ revoked, apps });
  })
  .post("/password/change", requireSession, validate("json", ChangePasswordInputSchema), async (c) => {
    await changePassword(c.get("deps"), c.get("actor"), c.get("session"), c.req.valid("json"));
    notifyAccount(c, "password-changed");
    return c.body(null, 204);
  })
  .post("/recovery-codes", requireSession, async (c) => {
    const codes = await regenerateRecoveryCodes(c.get("deps"), c.get("actor"), c.get("session"));
    return c.json({ recoveryCodes: codes });
  })
  .post("/totp/enroll", requireSession, async (c) => {
    return c.json(await enrollTotp(c.get("deps"), c.get("actor"), c.get("session")));
  })
  .post("/totp/confirm", requireSession, validate("json", TotpCodeInputSchema), async (c) => {
    await confirmTotp(c.get("deps"), c.get("actor"), c.get("session"), c.req.valid("json").code);
    notifyAccount(c, "sign-in-changed");
    return c.body(null, 204);
  })
  .post("/totp/disable", requireSession, validate("json", RemoveTotpInputSchema), async (c) => {
    await disableOwnTotp(c.get("deps"), factorSession(c), c.req.valid("json").password);
    notifyAccount(c, "sign-in-changed");
    return c.body(null, 204);
  });
