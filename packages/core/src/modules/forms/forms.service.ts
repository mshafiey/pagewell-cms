import type { ContactSubmit, NewsletterSubmit } from "@pagewell/schemas";
import type { Deps } from "../../deps.js";
import { AppError } from "../../errors.js";
import { ipRateKey } from "../../rate-key.js";
import { keyedHash } from "../auth/crypto.js";
import { countMessagesSince, insertMessage } from "./forms.repo.js";

// The two public forms. No actor and no audit row: the stored message is the record.
// The caller checks the captcha (`requireHuman`) and the request rate limit first.

type FormDeps = Pick<Deps, "db" | "clock" | "ids" | "config">;
/** The sender as the server sees them. The IP is only hashed, never stored. */
export type FormSender = { ip: string | undefined };

/** Messages one sender may leave per hour in one store (core contact and newsletter share one). */
export const FORM_LIMIT_PER_HOUR = 5;
const HOUR_MS = 3_600_000;

/**
 * A keyed hash of the IP (an IPv6 address by its /64) and the UTC day. Without the server key it
 * cannot be turned back into an IP, and the day keeps it from following a person for long.
 */
const formIpHash = (secret: string, ip: string | undefined, now: string) =>
  keyedHash(secret, "form-ip", `${ipRateKey(ip)}|${now.slice(0, 10)}`);

/** Counts what one sender (by IP hash) left since a time: the store of the form being sent. */
export type CountSince = (ipHash: string, since: string) => Promise<number>;

/**
 * The sender's IP hash, after checking they are under the hourly limit of the store `count` reads.
 * One query. Plugin visitor forms use it with their own table and may pass a lower `perHour`.
 */
export async function senderHash(
  deps: Pick<FormDeps, "config">,
  sender: FormSender,
  now: string,
  count: CountSince,
  perHour = FORM_LIMIT_PER_HOUR,
): Promise<string> {
  const ipHash = await formIpHash(deps.config.authSecret, sender.ip, now);
  const since = new Date(Date.parse(now) - HOUR_MS).toISOString();
  if ((await count(ipHash, since)) >= perHour) {
    throw new AppError("rate_limited", "Too many messages");
  }
  return ipHash;
}

const countIn =
  (deps: FormDeps): CountSince =>
  (ipHash, since) =>
    countMessagesSince(deps.db, ipHash, since);

/**
 * Stores one contact message. A filled trap field looks like success but stores nothing, so a
 * bot learns nothing. 2 queries.
 */
export async function submitContact(deps: FormDeps, input: ContactSubmit, sender: FormSender): Promise<void> {
  if (input.website) return;
  const now = deps.clock.now();
  const ipHash = await senderHash(deps, sender, now, countIn(deps));
  await insertMessage(deps.db, {
    id: deps.ids.newId(),
    name: input.name,
    email: input.email,
    message: input.message,
    locale: input.locale,
    ipHash,
    createdAt: now,
  });
}

/**
 * Stores one newsletter sign-up. Core sends no newsletters: the owner takes the addresses from
 * the messages screen. Every sign-up is stored, also an address already there: skipping it would
 * tell a stranger (through the hourly limit) whether an address is on the list. 2 queries.
 */
export async function submitNewsletter(
  deps: FormDeps,
  input: NewsletterSubmit,
  sender: FormSender,
): Promise<void> {
  if (input.website) return;
  const now = deps.clock.now();
  const ipHash = await senderHash(deps, sender, now, countIn(deps));
  await insertMessage(deps.db, {
    id: deps.ids.newId(),
    kind: "newsletter",
    name: "",
    email: input.email,
    message: "",
    locale: input.locale,
    ipHash,
    createdAt: now,
  });
}
