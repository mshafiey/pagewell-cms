import { href } from "@pagewell/render";
import type { Locale } from "@pagewell/schemas";
import { and, asc, eq, isNotNull, lt, lte, sql } from "drizzle-orm";
import {
  items,
  pages,
  pageTranslations,
  posts,
  postTranslations,
  webhookOutbox,
} from "../../db/schema/index.js";
import type { Deps } from "../../deps.js";
import { clockMs } from "../../ports/clock.js";
import { decryptSecret, hex, hmac, utf8 } from "../auth/crypto.js";
import { livePage, livePost } from "../live/live.rules.js";
import { safePublicUrl } from "../outgoing-url.js";
import type { LiveEvent } from "../site-changed.js";
import { findWebhook } from "./webhook.service.js";

// The webhook's outbox (ADR 0063): a live change only adds a row, so publishing never waits for the
// receiver. The jobs runner sends due rows, signed, and tries a failed one again a few times.

/** The most changes kept waiting; older ones are dropped first. */
export const WEBHOOK_OUTBOX_MAX = 200;
/** Sends per jobs run, so a run stays far below the query and time limits. */
export const WEBHOOK_PER_RUN = 5;
const TIMEOUT_MS = 5000;
/** Minutes to wait after each failed try; after the last, the change is dropped. */
const RETRY_MINUTES = [1, 5, 30, 120];
type Row = typeof webhookOutbox.$inferSelect;
/**
 * Where the site's pages live, for the addresses in a message. `origin` is the public site's; null
 * when the server does not know it: messages then carry no addresses (and say so in the log).
 */
export type WebhookSite = { origin: string | null; itemBase(type: string): string | undefined };

/**
 * Adds the outbox rows of each live change, only while a webhook is set: ONE statement per event,
 * however many items it names (the webhook check is part of the insert). The cap is applied when
 * rows are sent. Ids are ULIDs: they sort by time to the millisecond, so their order is kept.
 */
export function registerWebhookOutbox(deps: Pick<Deps, "db" | "ids" | "clock" | "hooks">): void {
  deps.hooks.on("content:live", async (event: LiveEvent) => {
    if (event.ids.length === 0) return;
    const now = deps.clock.now();
    const rows = JSON.stringify(event.ids.map((targetId) => [deps.ids.newId(), targetId]));
    await deps.db.run(sql`INSERT INTO webhook_outbox (id, event, type, target_id, at, next_at)
      SELECT json_extract(r.value, '$[0]'), ${event.change}, ${event.type}, json_extract(r.value, '$[1]'), ${now}, ${now}
      FROM json_each(${rows}) r WHERE EXISTS (SELECT 1 FROM webhook)`);
  });
}

/** `v1` of the `Pagewell-Signature` header: HMAC-SHA256 of `<t>.<body>` with the secret, hex. */
export async function webhookSignature(secret: string, t: number, body: string): Promise<string> {
  return hex(await hmac(utf8(secret), utf8(`${t}.${body}`)));
}

/**
 * The addresses of the changed item in each language, only while it is live now: none for an
 * unpublished change, and none once it left the live site (a draft's address never leaves the site).
 */
async function linksOf(deps: Pick<Deps, "db">, origin: string, base: string | undefined, row: Row) {
  if (row.event === "unpublished") return [];
  const at = (locale: string, parts: string[]) => ({
    locale,
    url: new URL(href(locale as Locale, parts), origin).href,
  });
  if (row.type === "post") {
    const rows = await deps.db
      .select({ locale: postTranslations.locale, slug: postTranslations.slug })
      .from(posts)
      .innerJoin(postTranslations, eq(postTranslations.postId, posts.id))
      .where(and(eq(posts.id, row.targetId), livePost));
    return rows.map((r) => at(r.locale, [r.slug]));
  }
  if (row.type === "page") {
    const rows = await deps.db
      .select({ locale: pageTranslations.locale, slug: pageTranslations.slug, isHome: pages.isHome })
      .from(pages)
      .innerJoin(pageTranslations, eq(pageTranslations.pageId, pages.id))
      .where(and(eq(pages.id, row.targetId), livePage));
    return rows.map((r) => at(r.locale, r.isHome ? [] : [r.slug]));
  }
  const [item] = await deps.db
    .select({ locale: items.locale, slug: items.slug })
    .from(items)
    .where(and(eq(items.id, row.targetId), isNotNull(items.published)));
  return item && base ? [at(item.locale, [base, item.slug])] : [];
}

/** One signed POST; true on a 2xx answer. A redirect is a failure: it is never followed. */
async function send(deps: Deps, url: URL, secret: string, body: string): Promise<boolean> {
  const t = Math.floor(clockMs(deps.clock) / 1000);
  const headers = {
    "content-type": "application/json",
    "pagewell-signature": `t=${t},v1=${await webhookSignature(secret, t, body)}`,
  };
  try {
    const signal = AbortSignal.timeout(TIMEOUT_MS);
    const res = await deps.fetch(url, { method: "POST", body, headers, signal });
    await res.body?.cancel();
    return res.status >= 200 && res.status < 300;
  } catch {
    return false;
  }
}

/** The row after a failed try: tried again later, or dropped after the last try. */
function failed(deps: Deps, row: Row) {
  const wait = RETRY_MINUTES[row.attempts];
  const at = eq(webhookOutbox.id, row.id);
  if (wait === undefined) {
    deps.log.warn("webhook change dropped", { type: row.type, attempts: row.attempts + 1 });
    return deps.db.delete(webhookOutbox).where(at);
  }
  const nextAt = new Date(clockMs(deps.clock) + wait * 60_000).toISOString();
  return deps.db
    .update(webhookOutbox)
    .set({ attempts: row.attempts + 1, nextAt })
    .where(at);
}

/**
 * The jobs runner's part: drops the oldest changes over the cap, then sends the due ones, oldest
 * first. Returns how many were sent.
 */
export async function deliverWebhooks(deps: Deps, site: WebhookSite): Promise<number> {
  const hook = await findWebhook(deps);
  const url = hook && safePublicUrl(hook.url);
  if (!hook || !url) return 0;
  const oldestKept = sql`(select id from ${webhookOutbox} order by id desc limit 1 offset ${WEBHOOK_OUTBOX_MAX - 1})`;
  const dropped = await deps.db
    .delete(webhookOutbox)
    .where(lt(webhookOutbox.id, oldestKept))
    .returning({ id: webhookOutbox.id });
  if (dropped.length) deps.log.warn("webhook changes dropped over the cap", { count: dropped.length });
  const due = await deps.db
    .select()
    .from(webhookOutbox)
    .where(lte(webhookOutbox.nextAt, deps.clock.now()))
    .orderBy(asc(webhookOutbox.id))
    .limit(WEBHOOK_PER_RUN);
  if (due.length === 0) return 0;
  const secret = new TextDecoder().decode(
    await decryptSecret(deps.config.authSecret, "webhook", hook.secretEnc),
  );
  // Without the public origin a message would carry a wrong address: it carries none.
  if (!site.origin) deps.log.warn("webhook links left out: the public site origin is not set");
  let sent = 0;
  for (const row of due) {
    const { event, type, targetId: id, at } = row;
    const links = site.origin ? await linksOf(deps, site.origin, site.itemBase(type), row) : [];
    const body = JSON.stringify({ event, type, id, at, links });
    const ok = await send(deps, url, secret, body);
    await (ok ? deps.db.delete(webhookOutbox).where(eq(webhookOutbox.id, row.id)) : failed(deps, row));
    if (ok) sent++;
  }
  return sent;
}
