import type { Message } from "@pagewell/schemas";
import type { EntryRow } from "../apps/inbox-view";

/** What a visitor sent, with the name of its language, as labels and plain text, empty parts left out (a sign-up is only an address). */
export const messageRows = (m: Message, language: string): EntryRow[] =>
  [
    { label: "Name", value: m.name },
    { label: "Email", value: m.email },
    { label: "Message", value: m.message },
    { label: "Language", value: language },
  ].filter((row) => row.value);

/** The list's name for a message: who wrote it. */
export const messageTitle = (m: Message): string => m.name || m.email;

/**
 * Opens the person's own email app. Encoded, so the address cannot add a subject or a copy to the link. An email
 * app decodes it again: that it is one address only is checked when the visitor sends it (the `email` of both form schemas).
 */
export const mailLink = (email: string): string =>
  `mailto:${encodeURIComponent(email).replaceAll("%40", "@")}`;
