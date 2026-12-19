import { sendAccountNotice } from "@pagewell/core";
import type { Context } from "hono";
import type { ServerEnv } from "../env.js";
import { afterResponse } from "./after-response.js";

type NoticeKind = Parameters<typeof sendAccountNotice>[3];

/** A security notice to the person's email after a sign-in change, sent after the response. */
export function notifyAccount(c: Context<ServerEnv>, kind: NoticeKind, to = c.get("session").email) {
  if (!to) return;
  const { platform } = c.env;
  afterResponse(c, () => sendAccountNotice(platform, platform.email, to, kind));
}

/** The session and actor, as the services that remove a sign-in method take them. */
export const factorSession = (c: Context<ServerEnv>) => ({ ...c.get("session"), actor: c.get("actor") });
