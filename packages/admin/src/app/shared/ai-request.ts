// What the owner copies into their own AI chat (31.20).

export const COPIED = "Copied. Paste it into your AI chat.";
export const NOT_COPIED = "Copying is blocked here. Select the text and copy it yourself.";

/** Someone's own words, made safe to quote: one line, no double quotes, not too long. */
export function quoted(text: string, max: number): string {
  return text.replace(/\s+/g, " ").replaceAll('"', "'").trim().slice(0, max);
}

/** One list, filled by the owner's AI (Lists, "Copy request"). */
export interface ListAsk {
  name: string;
  kind: string;
  languages: readonly string[];
  fields: readonly string[];
}

export function listRequest(ask: ListAsk): string {
  return [
    `Fill the list "${quoted(ask.name, 80)}" (${ask.kind}) of my Pagewell website.`,
    "First ask me for what you need, one question at a time. Use only facts I give you.",
    `Write it in ${ask.languages.join(", ")}. Each entry has: ${ask.fields.join(", ")}.`,
    "Save it in the test preview with change_website. Do not apply it: I check it and press Apply myself.",
  ].join("\n");
}

/** True when the text is on the clipboard. */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
