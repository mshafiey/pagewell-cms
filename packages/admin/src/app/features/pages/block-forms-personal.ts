import type { BlockType } from "@pagewell/schemas";
import type { BlockForm, Field } from "./block-forms";

// Forms of the Personal sections (14.22). Distances in km and climbs in metres; visitors switch to miles.
type PersonalType = "now" | "walk" | "walks" | "books" | "packing" | "notes-list" | "recommend";

const heading: Field = { key: "heading", label: "Heading", kind: "text" };
const text = (key: string, label: string): Field => ({ key, label, kind: "text" });
const area = (key: string, label: string): Field => ({ key, label, kind: "textarea" });
const num = (key: string, label: string): Field => ({ key, label, kind: "number" });
const link = (key: string, label: string): Field => ({ key, label, kind: "link" });
const media: Field = { key: "mediaId", label: "Media id", kind: "id" };
const walkStats = [num("km", "Distance (km)"), num("climb", "Climb (m)"), text("time", "Time")];

export const PERSONAL_FORMS: Record<PersonalType, BlockForm> & Partial<Record<BlockType, BlockForm>> = {
  now: {
    label: "Now cards",
    fields: [heading],
    list: {
      key: "items",
      label: "Card",
      item: [
        text("label", "Small label"),
        text("title", "Title"),
        text("meta", "Details"),
        num("progress", "Progress (0–100)"),
        link("link", "Link"),
      ],
    },
    blank: { items: [{ label: "", title: "" }] },
  },
  walk: {
    label: "Walk card",
    fields: [
      text("kicker", "Small label"),
      heading,
      area("body", "Text"),
      media,
      ...walkStats,
      area("heights", "Heights in m (comma separated)"),
      text("profile", "Profile caption"),
      link("link", "Button"),
    ],
    blank: { heading: "" },
  },
  walks: {
    label: "Walks grid",
    fields: [heading, { key: "map", label: "Show the map with pins", kind: "checkbox" }],
    list: {
      key: "items",
      label: "Walk",
      item: [
        text("name", "Name"),
        text("region", "Region"),
        text("level", "Level (becomes a filter)"),
        ...walkStats,
        area("text", "Text"),
        media,
        num("x", "Map pin across (0–100)"),
        num("y", "Map pin down (0–100)"),
        link("link", "Link"),
      ],
    },
    blank: { items: [{ name: "" }] },
  },
  books: {
    label: "Bookshelf",
    fields: [
      heading,
      text("goalLabel", "Goal label"),
      num("goalDone", "Books read"),
      num("goalTotal", "Goal"),
      text("goalNote", "Goal note"),
    ],
    list: {
      key: "items",
      label: "Book",
      item: [
        text("title", "Title"),
        text("author", "Author"),
        text("shelf", "Shelf (becomes a tab)"),
        text("lang", "Language (becomes a filter)"),
        text("year", "Year"),
        num("stars", "Stars (1–5)"),
        area("note", "My note"),
        area("line", "Favourite line"),
      ],
    },
    blank: { items: [{ title: "", shelf: "" }] },
  },
  packing: {
    label: "Packing list",
    fields: [heading, area("body", "Text")],
    list: { key: "items", label: "Thing", item: [text("name", "Name"), text("weight", "Weight")] },
    blank: { items: [{ name: "" }] },
  },
  "notes-list": {
    label: "Notes by month",
    fields: [heading],
    list: {
      key: "items",
      label: "Note",
      item: [
        text("date", "Date (YYYY-MM-DD)"),
        text("title", "Title"),
        area("text", "Text"),
        area("tags", "Tags (one per line)"),
        link("link", "Link"),
      ],
    },
    blank: { items: [{ date: "", title: "" }] },
  },
  recommend: {
    label: "Recommend a book form",
    fields: [
      text("kicker", "Small line above the heading"),
      heading,
      area("intro", "Intro"),
      text("button", "Button"),
      { key: "mediaId", label: "Photo beside the form (media id)", kind: "id" },
    ],
    blank: {},
  },
};
