import { type BlockType, CHART_KINDS, EMBED_NAMES } from "@pagewell/schemas";
import type { BlockForm, Field } from "./block-forms";

// Forms of the phase 24 blocks: players of other sites (24.18), news sections (24.19), slider (24.20), chart (24.21).
type NewsType = "embed" | "news-sections" | "slider" | "chart";

const heading: Field = { key: "heading", label: "Heading", kind: "text" };
export const CHART_SERIES_LABEL = "Names of the lines or bar colours, one per line (only with two or more)";
export const CHART_VALUES_LABEL =
  "Value (with more than one name: one value each, separated by commas; write 1200, not 1,200)";
export const EMBED_LINK_LABEL = `Link to a video, an episode or a list (${EMBED_NAMES})`;

export const NEWS_FORMS: Record<NewsType, BlockForm> & Partial<Record<BlockType, BlockForm>> = {
  // The server checks each link against the list of services and names them when it refuses one.
  embed: {
    label: "Videos and audio from other sites",
    fields: [heading],
    list: { key: "items", label: "Link", item: [{ key: "link", label: EMBED_LINK_LABEL, kind: "text" }] },
    blank: { items: [{ link: "" }] },
  },
  // Photos with a title, a caption and a link; or, with a tick, the newest or the featured posts (the photos are then not used).
  slider: {
    label: "Slider",
    fields: [
      heading,
      { key: "fromPosts", label: "Show the newest posts instead of photos", kind: "checkbox" },
      { key: "featuredOnly", label: "Show only featured posts instead of photos", kind: "checkbox" },
      { key: "count", label: "How many posts (2 to 8)", kind: "number" },
    ],
    list: {
      key: "slides",
      label: "Slide",
      item: [
        { key: "mediaId", label: "Media id", kind: "id" },
        { key: "title", label: "Title", kind: "text" },
        { key: "caption", label: "Caption", kind: "text" },
        { key: "href", label: "Link address", kind: "id" },
      ],
    },
    blank: { fromPosts: false, featuredOnly: false, count: 4, slides: [{ mediaId: "" }] },
  },
  // The numbers are typed here; the site draws the chart and shows the same numbers as a table.
  chart: {
    label: "Chart",
    fields: [
      heading,
      { key: "intro", label: "Intro", kind: "textarea" },
      { key: "kind", label: "Kind", kind: "choice", options: CHART_KINDS },
      { key: "series", label: CHART_SERIES_LABEL, kind: "textarea" },
      { key: "source", label: "Source line", kind: "text" },
    ],
    list: {
      key: "points",
      label: "Point",
      item: [
        { key: "label", label: "Label", kind: "text" },
        { key: "values", label: CHART_VALUES_LABEL, kind: "numbers" },
      ],
    },
    blank: { kind: "bar", points: [{ label: "", values: [0] }] },
  },
  // 2 to 4 categories; each shows its newest posts, the first with its photo.
  "news-sections": {
    label: "News sections",
    fields: [heading, { key: "count", label: "Posts in each (1 to 5)", kind: "number" }],
    list: {
      key: "items",
      label: "Category",
      item: [{ key: "categoryId", label: "Category", kind: "category" }],
    },
    blank: { count: 3, items: [{ categoryId: "" }, { categoryId: "" }] },
  },
};
