import type { TemporaryThings } from "@pagewell/schemas";

/** "Hide for now" hides the card this long, for that person. */
export const HIDE_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

export type TemporaryPart = "address" | "email";

/** The parts of the card to show: only the true ones, none while hidden. Empty = no card. */
export function temporaryParts(
  facts: TemporaryThings | null,
  hiddenAt: number | null,
  now: number,
): TemporaryPart[] {
  if (!facts) return [];
  if (hiddenAt !== null && now - hiddenAt < HIDE_DAYS * DAY_MS) return [];
  const parts: TemporaryPart[] = [];
  if (facts.address) parts.push("address");
  if (facts.email) parts.push("email");
  return parts;
}

export const TEMPORARY_TITLE = { 1: "One thing is temporary", 2: "Two things are temporary" } as const;

/** The words on the card. The address itself is shown on its own line above the sentence. */
export const TEMPORARY_TEXT = {
  intro: "Your site works. Change these when you are ready; there is no hurry.",
  address:
    "This is a free starter address. Your own name, like yourname.com, looks better and is easier to remember.",
  email: "Login emails come from a shared sender. With your own sender they carry your name.",
} as const;

/** Plain words, no terminal: the owner asks, the person who set up the site does the technical part. */
export const HOW_TO = {
  address: {
    link: "How to get your own address",
    steps: [
      "Choose a name for your site, like yourname.com, and buy it. Any shop for web names works. You pay for it by the year.",
      "Tell the person who set up your site which name you bought.",
      "They connect it. Your pages, posts and photos stay as they are.",
    ],
    note: "After the move you sign in at the new address. The person who set up your site tells you where.",
  },
  email: {
    link: "How to set up your own emails",
    steps: [
      "You need your own address first, a name like yourname.com.",
      "Ask the person who set up your site to turn on your own sender.",
      "From then on, login emails carry your name.",
    ],
    note: "Until then nothing is broken: emails still arrive, from the shared sender.",
  },
} as const;
