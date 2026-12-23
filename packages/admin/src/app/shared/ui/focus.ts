/** The one visible focus ring used by every interactive UI component. */
export const FOCUS_RING =
  "outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-bg";

let counter = 0;
/** Unique ids for label/aria wiring (`pw-<prefix>-<n>`). */
export function uid(prefix: string): string {
  counter += 1;
  return `pw-${prefix}-${counter}`;
}
