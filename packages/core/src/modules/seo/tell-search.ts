import type { Settings } from "@pagewell/schemas";
import type { Deps } from "../../deps.js";
import { readSiteVersion } from "../live/site-version.js";
import { findSandbox } from "../sandbox/sandbox.repo.js";
import { getSettings } from "../settings/settings.service.js";
import { searchKey } from "./search-key.js";

// Tells Bing and the other search engines of IndexNow which pages are new, changed or gone (ADR 0104). Google does not
// take part.

/** One of them is enough: it tells the others. Each has its own limits; the shared address (the second) is often busy. */
const ENGINES = [
  "https://www.bing.com/indexnow",
  "https://api.indexnow.org/indexnow",
  "https://search.seznam.cz/indexnow",
];
/** What was told last, and when the next message may go. */
export const TOLD_KEY = "search:told";
const PAUSE = 30 * 60_000;
const PAUSE_AFTER_ERROR = 3_600_000;
const LONGEST_PAUSE = 24 * 3_600_000;
const TIMEOUT = 10_000;
/** The most addresses one message may have. */
const MOST = 10_000;

/** Each page that is open for search engines, with the time of its last change (empty: not known). */
export type OpenPages = Record<string, string>;
type Told = { version: number; next: number; pages: OpenPages };

/** No search engine took the message. `wait`: how long they asked us to wait, in milliseconds. */
class NotTaken extends Error {
  constructor(
    answers: string[],
    readonly wait: number,
  ) {
    super(`the search engines answered ${answers.join(", ")}`);
  }
}

/** Gives the message to the first search engine that takes it, and names that one. */
async function send({ config, fetch }: Deps, origin: string, urlList: string[]): Promise<string> {
  const body = JSON.stringify({
    host: new URL(origin).host,
    key: await searchKey(config, origin),
    urlList,
  });
  const headers = { "content-type": "application/json; charset=utf-8" };
  const answers: string[] = [];
  let wait = 0;
  for (const engine of ENGINES) {
    const url = new URL(engine);
    const signal = AbortSignal.timeout(TIMEOUT);
    const response = await fetch(url, { method: "POST", headers, body, signal }).catch(() => null);
    if (response?.status === 200 || response?.status === 202) return url.host;
    answers.push(`${url.host}: ${response?.status ?? "no answer"}`);
    wait = Math.max(wait, Number(response?.headers.get("retry-after")) * 1000 || 0);
    // Another one would find the same mistake in the message.
    if (response && response.status !== 429 && response.status < 500) break;
  }
  throw new NotTaken(answers, wait);
}

/** Sends the difference between what is open now and what was told, and keeps it in `told`. */
async function tellChanges(deps: Deps, origin: string, told: Told, open: OpenPages): Promise<boolean> {
  const changed = Object.keys(open).filter((url) => open[url] !== told.pages[url]);
  const gone = Object.keys(told.pages).filter((url) => !(url in open));
  const waiting = [...changed, ...gone];
  const list = waiting.slice(0, MOST);
  if (list.length > 0) {
    const by = await send(deps, origin, list);
    deps.log.info("told the search engines", { by, pages: list.length });
  }
  for (const url of list) {
    const date = open[url];
    if (date === undefined) delete told.pages[url];
    else told.pages[url] = date;
  }
  return waiting.length === list.length;
}

/**
 * Tells the search engines what changed since the last message, when the owner turned it on. Gives 1 when it used this
 * run: reading every open page costs queries, so the other jobs wait for the next run. Else 0.
 */
export async function tellSearchEngines(
  deps: Deps,
  origin: string,
  openPages: (settings: Settings) => Promise<OpenPages>,
): Promise<0 | 1> {
  if (deps.config.env !== "production" || !origin.startsWith("https:")) return 0;
  const { settings } = await getSettings(deps);
  if (!settings.tellSearchEngines) return 0;
  const now = Date.parse(deps.clock.now());
  const kept = await deps.kv.get(TOLD_KEY);
  const told: Told = kept ? JSON.parse(kept) : { version: 0, next: 0, pages: {} };
  if (now < told.next) return 0;
  const version = await readSiteVersion(deps);
  // The sample site is not the owner's: nobody hears of it.
  if (version === told.version || (await findSandbox(deps.db))) return 0;
  try {
    if (await tellChanges(deps, origin, told, await openPages(settings))) told.version = version;
    told.next = now + PAUSE;
  } catch (error) {
    const asked = error instanceof NotTaken ? error.wait : 0;
    told.next = now + Math.min(Math.max(PAUSE_AFTER_ERROR, asked), LONGEST_PAUSE);
    deps.log.error("could not tell the search engines", { error });
  }
  await deps.kv.put(TOLD_KEY, JSON.stringify(told));
  return 1;
}
