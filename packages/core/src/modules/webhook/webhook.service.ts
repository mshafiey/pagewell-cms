import { eq } from "drizzle-orm";
import type { Actor } from "../../actor.js";
import { runBatch } from "../../db/db.js";
import { webhook, webhookOutbox } from "../../db/schema/index.js";
import type { Deps } from "../../deps.js";
import { AppError } from "../../errors.js";
import { requirePermission } from "../../permissions/permissions.js";
import { recordAudit } from "../audit/audit.service.js";
import { encryptSecret, randomToken, utf8 } from "../auth/crypto.js";
import { safePublicUrl } from "../outgoing-url.js";
import { requireHumanPermission } from "../site-changed.js";

// The site's one outgoing webhook (ADR 0063). Only a person sets, rotates or removes it; the signing
// secret is made here, shown once in the answer and kept only encrypted. Audit rows name the host only.

const BAD_URL =
  "Give a full https address on the internet, like https://example.com/hooks/pagewell (no IP numbers, local names or ports).";

/** The webhook row, or null while none is set. One query. */
export async function findWebhook(deps: Pick<Deps, "db">) {
  const [row] = await deps.db.select().from(webhook).where(eq(webhook.id, 1));
  return row ?? null;
}

/** The webhook without its secret, or null. People with `settings:manage` see it all; the AI sees `{ set, host }`. */
async function viewWebhook(deps: Pick<Deps, "db">) {
  const row = await findWebhook(deps);
  return row && { url: row.url, host: new URL(row.url).host, updatedAt: row.updatedAt };
}

/** Whether a webhook is set, and its host: all the AI may know of it. */
export const webhookState = async (deps: Pick<Deps, "db">) => {
  const view = await viewWebhook(deps);
  return { set: view !== null, host: view?.host ?? null };
};

/** The webhook for the people who manage settings: its address, never the secret. */
export async function getWebhook(deps: Deps, actor: Actor) {
  requirePermission(actor, "settings:manage");
  return viewWebhook(deps);
}

async function store(deps: Deps, actor: Actor, url: URL, action: "webhook.set" | "webhook.rotate") {
  const secret = randomToken();
  const now = deps.clock.now();
  const row = {
    url: url.href,
    secretEnc: await encryptSecret(deps.config.authSecret, "webhook", utf8(secret)),
    updatedAt: now,
    updatedBy: actor.userId,
  };
  await deps.db
    .insert(webhook)
    .values({ id: 1, ...row })
    .onConflictDoUpdate({ target: webhook.id, set: row });
  await recordAudit(deps, actor, { action, targetType: "webhook", meta: { host: url.host } });
  // The only time the secret leaves the server: the person copies it to the receiver now.
  return { url: url.href, host: url.host, secret };
}

/** Sets (or moves) the webhook with a new secret. */
export async function setWebhook(deps: Deps, actor: Actor, rawUrl: string) {
  requireHumanPermission(actor, "settings:manage");
  const url = safePublicUrl(rawUrl);
  if (!url) throw new AppError("validation", BAD_URL);
  return store(deps, actor, url, "webhook.set");
}

/** A new secret for the same address; the old one stops working at once. */
export async function rotateWebhookSecret(deps: Deps, actor: Actor) {
  requireHumanPermission(actor, "settings:manage");
  const row = await findWebhook(deps);
  if (!row) throw new AppError("not_found", "No webhook is set");
  return store(deps, actor, new URL(row.url), "webhook.rotate");
}

/** Removes the webhook and every change still waiting to be sent. */
export async function removeWebhook(deps: Deps, actor: Actor): Promise<void> {
  requireHumanPermission(actor, "settings:manage");
  const row = await findWebhook(deps);
  if (!row) return;
  await runBatch(deps.db, [deps.db.delete(webhook), deps.db.delete(webhookOutbox)]);
  const meta = { host: new URL(row.url).host };
  await recordAudit(deps, actor, { action: "webhook.remove", targetType: "webhook", meta });
}
