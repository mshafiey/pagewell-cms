/** A button that runs one of the browser's own editing commands. */
export type Tool = { label: string; command: string; value?: string };
/** A button that first asks for something. */
export type Panel = "link" | "photos" | "player";

export const TOOLS: readonly Tool[] = [
  { label: "Text", command: "formatBlock", value: "p" },
  { label: "Heading", command: "formatBlock", value: "h2" },
  { label: "Small heading", command: "formatBlock", value: "h3" },
  { label: "Bold", command: "bold" },
  { label: "Italic", command: "italic" },
  { label: "Bullets", command: "insertUnorderedList" },
  { label: "Numbers", command: "insertOrderedList" },
  { label: "Quote", command: "formatBlock", value: "blockquote" },
  { label: "Undo", command: "undo" },
];

export const PANELS: readonly { label: string; panel: Panel }[] = [
  { label: "Link", panel: "link" },
  { label: "Photos", panel: "photos" },
  { label: "Video or audio", panel: "player" },
];
