import { type BlockType, CATEGORY_ICONS } from "@pagewell/schemas";
import type { BlockForm, Field } from "./block-forms";

// Forms of the Company sections (14.20). "One per line" boxes become lists on the page.
type CompanyType =
  "proposal" | "logos" | "connect" | "rules" | "roles" | "apps" | "band" | "plans" | "compare" | "costs";

const heading: Field = { key: "heading", label: "Heading", kind: "text" };
const text = (key: string, label: string): Field => ({ key, label, kind: "text" });
const area = (key: string, label: string): Field => ({ key, label, kind: "textarea" });
const link = (key: string, label: string): Field => ({ key, label, kind: "link" });

export const COMPANY_FORMS: Record<CompanyType, BlockForm> & Partial<Record<BlockType, BlockForm>> = {
  proposal: {
    label: "Hero with proposal card",
    fields: [
      text("kicker", "Small label"),
      heading,
      area("lede", "Text"),
      link("cta", "Button"),
      link("cta2", "Second button"),
      text("note", "Small note"),
      text("agent", "Card title (who proposes)"),
      area("intro", "Card intro"),
      text("approve", "Approve button"),
      text("reject", "Reject button"),
      text("log", "Card footnote"),
    ],
    list: { key: "items", label: "Proposed change", item: [text("title", "Title"), text("meta", "Details")] },
    blank: { heading: "", agent: "", approve: "Approve", reject: "Reject", items: [{ title: "" }] },
  },
  logos: {
    label: "Works-with strip",
    fields: [text("label", "Label")],
    list: { key: "items", label: "Name", item: [text("name", "Name")] },
    blank: { items: [{ name: "" }] },
  },
  connect: {
    label: "Connect box",
    fields: [
      heading,
      area("body", "Text"),
      area("tags", "Tags (one per line)"),
      text("step1", "Step 1 label"),
      text("url", "Link to copy"),
      text("step2", "Step 2 label"),
      text("toolsTitle", "Tool list title"),
    ],
    list: { key: "items", label: "Tool", item: [text("name", "Name"), text("text", "What it does")] },
    blank: { heading: "", url: "", items: [{ name: "" }] },
  },
  rules: {
    label: "Can / never lists",
    fields: [
      heading,
      text("canTitle", "Can title"),
      area("can", "Can (one per line)"),
      text("neverTitle", "Never title"),
      area("never", "Never (one per line)"),
    ],
    blank: { canTitle: "", neverTitle: "" },
  },
  roles: {
    label: "Role chips",
    fields: [heading, area("intro", "Intro")],
    list: {
      key: "items",
      label: "Role",
      item: [text("name", "Role"), area("tools", "What it can use (one per line)")],
    },
    blank: { items: [{ name: "" }] },
  },
  apps: {
    label: "Apps grid",
    fields: [heading],
    list: {
      key: "items",
      label: "App",
      item: [
        { key: "icon", label: "Icon", kind: "choice", options: CATEGORY_ICONS },
        text("title", "Name"),
        area("body", "Text"),
        text("meta", "Small line"),
        { key: "status", label: "Badge", kind: "choice", options: ["ready", "soon"] },
      ],
    },
    blank: { items: [{ title: "" }] },
  },
  band: {
    label: "Dark band with columns",
    fields: [heading],
    list: { key: "items", label: "Column", item: [text("title", "Title"), area("body", "Text")] },
    blank: { items: [{ title: "" }] },
  },
  plans: {
    label: "Plans",
    fields: [
      heading,
      text("monthly", "Monthly switch label"),
      text("yearly", "Yearly switch label"),
      text("note", "Note under the plans"),
    ],
    list: {
      key: "items",
      label: "Plan",
      item: [
        text("name", "Name"),
        text("for", "Who it is for"),
        text("price", "Price"),
        text("yearPrice", "Price when paid yearly"),
        text("per", "Per (e.g. / month)"),
        text("note", "Small note"),
        area("features", "Features (one per line)"),
        link("link", "Button"),
        { key: "best", label: "Most popular", kind: "checkbox" },
      ],
    },
    blank: { items: [{ name: "", price: "" }] },
  },
  compare: {
    label: "Comparison table",
    fields: [heading, text("columns", "Columns (split with |)")],
    list: {
      key: "items",
      label: "Row",
      item: [
        text("label", "Feature"),
        text("values", "Values (split with |; a tick or a dash marks yes or no)"),
      ],
    },
    blank: { columns: "", items: [{ label: "", values: "" }] },
  },
  costs: {
    label: "Cost list",
    fields: [heading, area("body", "Text")],
    list: {
      key: "items",
      label: "Cost",
      item: [text("what", "What"), text("who", "Paid to"), text("price", "Price")],
    },
    blank: { items: [{ what: "", price: "" }] },
  },
};
