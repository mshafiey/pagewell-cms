import {
  afterFirstFactor,
  completeSetup,
  emailSetupLink,
  type LoginMethod,
  loginWithPassword,
  requestLoginLink,
  requireHuman,
  resetWithRecoveryCode,
  setPasswordWithLink,
  signInWithLink,
} from "@pagewell/core";
import type { Platform } from "@pagewell/core/ports";
import {
  CaptchaInputSchema,
  EmailRequestInputSchema,
  LinkTokenInputSchema,
  type LoginConfig,
  LoginInputSchema,
  RecoveryResetInputSchema,
  SetPasswordInputSchema,
  SetupInputSchema,
} from "@pagewell/schemas";
import { type Context, Hono } from "hono";
import type { ServerEnv } from "../env.js";
import { afterResponse } from "../internal/after-response.js";
import { enforceLimit } from "../internal/rate-limit.js";
import { startSession } from "../internal/session.js";
import { validate } from "../internal/validate.js";

// Sign-in without a session: password, one-time links, recovery codes and the first owner.
// Order per request: schema → captcha → per-account limit → core (its own limits, then the hash).

/** The bot check on the admin host, before any per-account count, so nobody can lock a person out. */
function checkHuman(c: Context<ServerEnv>, token: string) {
  const { captcha, config } = c.env.platform;
  return requireHuman(captcha, { token, hostname: new URL(config.adminOrigin).hostname, ip: c.env.clientIp });
}

/** Per login name, before the hash or the email: parallel guesses and inbox flooding. Known or not, one answer. */
const limitAccount = (c: Context<ServerEnv>, login: string) =>
  enforceLimit(c, "account", login.trim().toLowerCase());

/**
 * A first factor passed (password, link, reset): sign in now, or answer with the second-factor ticket.
 * A reset never skips the second factor: whoever holds a reset link or a code still needs it.
 */
async function finishLogin(c: Context<ServerEnv>, userId: string, method: LoginMethod, extra = {}) {
  const result = await afterFirstFactor(c.get("deps"), userId);
  if (result.status !== "signed_in") return c.json({ ...result, ...extra });
  const notice = await startSession(c, userId, method);
  return c.json({ ...result, notice, ...extra });
}

const SENT = { sent: true } as const;

/** What the sign-in screens need to know before anybody signed in. */
const loginConfig = ({ captcha, email, config }: Platform): LoginConfig => ({
  captchaSiteKey: captcha.siteKey ?? null,
  email: !email.off,
  setupEmail: !email.off && Boolean(config.ownerEmail),
});

export const loginRoutes: Hono<ServerEnv> = new Hono<ServerEnv>()
  // The same public value for everyone: browsers may keep it for 5 minutes.
  .get("/login-config", (c) =>
    c.json(loginConfig(c.env.platform), 200, { "cache-control": "public, max-age=300" }),
  )
  .post("/login", validate("json", LoginInputSchema), async (c) => {
    const { login, password, captchaToken } = c.req.valid("json");
    await checkHuman(c, captchaToken);
    await limitAccount(c, login);
    const userId = await loginWithPassword(c.get("deps"), { login, password, ip: c.env.clientIp });
    return finishLogin(c, userId, "password");
  })
  .post("/link", validate("json", EmailRequestInputSchema), async (c) => {
    const { email, captchaToken } = c.req.valid("json");
    await checkHuman(c, captchaToken);
    await limitAccount(c, email);
    afterResponse(c, () => requestLoginLink(c.get("deps"), c.env.platform.email, email, "login"));
    return c.json(SENT, 202);
  })
  .post("/link/verify", validate("json", LinkTokenInputSchema), async (c) => {
    const user = await signInWithLink(c.get("deps"), c.req.valid("json").token);
    return finishLogin(c, user.id, user.method);
  })
  .post("/password/forgot", validate("json", EmailRequestInputSchema), async (c) => {
    const { email, captchaToken } = c.req.valid("json");
    await checkHuman(c, captchaToken);
    await limitAccount(c, email);
    afterResponse(c, () => requestLoginLink(c.get("deps"), c.env.platform.email, email, "reset"));
    return c.json(SENT, 202);
  })
  .post("/password/set", validate("json", SetPasswordInputSchema), async (c) => {
    const { token, password } = c.req.valid("json");
    const userId = await setPasswordWithLink(c.get("deps"), token, password);
    return finishLogin(c, userId, "link");
  })
  .post("/recovery", validate("json", RecoveryResetInputSchema), async (c) => {
    const { login, code, password, captchaToken } = c.req.valid("json");
    await checkHuman(c, captchaToken);
    await limitAccount(c, login);
    const { userId, codesLeft } = await resetWithRecoveryCode(c.get("deps"), { login, code, password });
    return finishLogin(c, userId, "password", { codesLeft });
  })
  // The email goes to the address in the operator's settings, never to one from the request.
  .post("/setup/link", validate("json", CaptchaInputSchema), async (c) => {
    await checkHuman(c, c.req.valid("json").captchaToken);
    afterResponse(c, () => emailSetupLink(c.get("deps"), c.env.platform.email));
    return c.json(SENT, 202);
  })
  // The link token is the proof (no captcha). The codes are shown once: this answer is the only copy.
  .post("/setup", validate("json", SetupInputSchema), async (c) => {
    const { userId, recoveryCodes } = await completeSetup(c.get("deps"), c.req.valid("json"));
    await startSession(c, userId, "setup");
    return c.json({ status: "signed_in", userId, recoveryCodes }, 201);
  });
