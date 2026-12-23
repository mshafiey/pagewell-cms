import { type BlockType, CATEGORY_ICONS, type ListType } from "@pagewell/schemas";
import { COMPANY_FORMS } from "./block-forms-company";
import { LIST_FORMS } from "./block-forms-lists";
import { NEWS_FORMS } from "./block-forms-news";
import { PERSONAL_FORMS } from "./block-forms-personal";
import { SECTION_BLANKS } from "./templates";

/** Form metadata per core block type. Zod (`BlockSchema`) stays the only validator. */
export type FieldKind =
  | "text"
  | "textarea"
  | "number"
  | "checkbox"
  | "side"
  | "choice"
  | "richtext"
  | "link"
  /** A short list of numbers typed as "12, 7" (24.21: a chart point's values, one per series). */
  | "numbers"
  /** One of the site's categories, chosen by name (24.19); the block keeps its id. */
  | "category"
  /** One of the website's lists of this section's kind, chosen by name (31.7). */
  | "list"
  | "id";

export interface Field {
  key: string;
  label: string;
  kind: FieldKind;
  /** `choice` only: the allowed values ("" = none is always offered). */
  options?: readonly string[];
  /** `list` only: the kind of list this section shows. */
  listType?: ListType;
}

export interface ListField {
  key: string;
  label: string;
  /** Fields of one list item. */
  item: Field[];
}

export interface BlockForm {
  label: string;
  fields: Field[];
  list?: ListField;
  /** Starting data for a new block. */
  blank: Record<string, unknown>;
}

const heading: Field = { key: "heading", label: "Heading", kind: "text" };
const media: Field = { key: "mediaId", label: "Media id", kind: "id" };
const title: Field = { key: "title", label: "Title", kind: "text" };
const body: Field = { key: "body", label: "Text", kind: "textarea" };
const cardItem: Field[] = [
  { key: "icon", label: "Icon", kind: "choice", options: CATEGORY_ICONS },
  title,
  { key: "body", label: "Text", kind: "textarea" },
  media,
  { key: "link", label: "Link", kind: "link" },
];

export const BLOCK_FORMS: Record<BlockType, BlockForm> = {
  hero: {
    label: "Hero",
    fields: [
      heading,
      { key: "subheading", label: "Subheading", kind: "textarea" },
      media,
      { key: "cta", label: "Button", kind: "link" },
      { key: "openBadge", label: "Show open now", kind: "checkbox" },
    ],
    blank: { heading: "" },
  },
  "text-image": {
    label: "Text and image",
    fields: [
      heading,
      { key: "body", label: "Text", kind: "richtext" },
      media,
      { key: "imageSide", label: "Image side", kind: "side" },
    ],
    blank: SECTION_BLANKS["text-image"],
  },
  cards: {
    label: "Cards",
    fields: [heading],
    list: { key: "cards", label: "Card", item: cardItem },
    blank: { cards: [{ title: "" }] },
  },
  "latest-posts": {
    label: "Latest posts",
    fields: [
      heading,
      { key: "count", label: "How many", kind: "number" },
      { key: "categoryId", label: "Only this category", kind: "category" },
    ],
    blank: { count: 3 },
  },
  services: {
    label: "Services",
    fields: [heading],
    list: { key: "items", label: "Service", item: cardItem },
    blank: { items: [{ title: "" }] },
  },
  team: {
    label: "Team",
    fields: [heading],
    list: {
      key: "members",
      label: "Member",
      item: [
        { key: "name", label: "Name", kind: "text" },
        { key: "role", label: "Role", kind: "text" },
        { key: "email", label: "Email", kind: "text" },
        media,
      ],
    },
    blank: { members: [{ name: "" }] },
  },
  testimonials: {
    label: "Testimonials",
    fields: [heading],
    list: {
      key: "items",
      label: "Testimonial",
      item: [
        { key: "quote", label: "Quote", kind: "textarea" },
        { key: "author", label: "Author", kind: "text" },
        { key: "role", label: "Role", kind: "text" },
        { key: "stars", label: "Stars (1–5)", kind: "number" },
      ],
    },
    blank: { items: [{ quote: "", author: "" }] },
  },
  faq: {
    label: "FAQ",
    fields: [heading],
    list: {
      key: "items",
      label: "Question",
      item: [
        { key: "question", label: "Question", kind: "text" },
        { key: "answer", label: "Answer", kind: "textarea" },
      ],
    },
    blank: { items: [{ question: "", answer: "" }] },
  },
  cta: {
    label: "Call to action",
    fields: [
      heading,
      { key: "body", label: "Text", kind: "textarea" },
      { key: "link", label: "Button", kind: "link" },
    ],
    blank: { heading: "", link: { label: "", href: "" } },
  },
  contact: {
    label: "Contact",
    fields: [
      heading,
      { key: "intro", label: "Intro", kind: "textarea" },
      { key: "address", label: "Address", kind: "textarea" },
      { key: "phone", label: "Phone", kind: "text" },
      { key: "email", label: "Email", kind: "text" },
      { key: "hours", label: "Opening hours", kind: "textarea" },
      { key: "showMap", label: "Show map", kind: "checkbox" },
      { key: "topics", label: "Topic chips (one per line)", kind: "textarea" },
      { key: "slotsTitle", label: "Demo box title", kind: "text" },
      { key: "slotsText", label: "Demo box text", kind: "textarea" },
      { key: "slots", label: "Demo times (one per line)", kind: "textarea" },
    ],
    blank: SECTION_BLANKS.contact,
  },
  stats: {
    label: "Numbers",
    fields: [heading],
    list: {
      key: "items",
      label: "Number",
      item: [
        { key: "value", label: "Value", kind: "text" },
        { key: "label", label: "Label", kind: "text" },
      ],
    },
    blank: { items: [{ value: "", label: "" }] },
  },
  steps: {
    label: "Steps",
    fields: [heading],
    list: { key: "items", label: "Step", item: [title, body] },
    blank: { items: [{ title: "" }] },
  },
  timeline: {
    label: "Timeline",
    fields: [heading],
    list: {
      key: "items",
      label: "Moment",
      item: [
        { key: "when", label: "When", kind: "text" },
        title,
        body,
        { key: "link", label: "Link on the title", kind: "link" },
      ],
    },
    blank: { items: [{ when: "", title: "" }] },
  },
  "photo-quote": {
    label: "Photo with quote",
    fields: [
      media,
      { key: "quote", label: "Quote", kind: "textarea" },
      { key: "author", label: "Author", kind: "text" },
      { key: "role", label: "Role", kind: "text" },
    ],
    blank: { quote: "" },
  },
  newsletter: {
    label: "Newsletter box",
    fields: [heading, body, { key: "button", label: "Button", kind: "text" }],
    blank: { heading: "" },
  },
  mosaic: {
    label: "Photo mosaic",
    fields: [heading],
    list: { key: "photos", label: "Photo", item: [media] },
    blank: SECTION_BLANKS.mosaic,
  },
  jobs: {
    label: "Jobs",
    fields: [heading, { key: "intro", label: "Intro", kind: "textarea" }],
    list: {
      key: "items",
      label: "Job",
      item: [
        title,
        { key: "meta", label: "Place and hours", kind: "text" },
        { key: "link", label: "Link", kind: "link" },
      ],
    },
    blank: { items: [{ title: "" }] },
  },
  "side-text": {
    label: "Text with side heading",
    fields: [heading, { key: "body", label: "Text", kind: "richtext" }],
    blank: { heading: "", body: { type: "doc", content: [{ type: "paragraph" }] } },
  },
  ...COMPANY_FORMS,
  ...NEWS_FORMS,
  ...PERSONAL_FORMS,
  ...LIST_FORMS,
};
