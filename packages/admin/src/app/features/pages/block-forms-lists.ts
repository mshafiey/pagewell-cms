import type { ListType } from "@pagewell/schemas";
import type { BlockForm, Field } from "./block-forms";

// Sections that show a list (31.7): the owner picks one here; its entries are edited in Lists.
type ListSection = `list-${ListType}`;

const form = (label: string, listType: ListType, more: Field[] = []): BlockForm => ({
  label,
  fields: [
    { key: "listId", label: "List", kind: "list", listType },
    { key: "hideTitle", label: "Hide the list’s name and text", kind: "checkbox" },
    ...more,
  ],
  blank: {},
});

export const LIST_FORMS: Record<ListSection, BlockForm> = {
  "list-prices": form("Price list (from Lists)", "prices", [
    { key: "sticky", label: "Tabs look: keep the tabs on screen", kind: "checkbox" },
    { key: "asideTitle", label: "Tabs look: side box title", kind: "text" },
    { key: "aside", label: "Tabs look: side box lines (one per line)", kind: "textarea" },
    { key: "allergens", label: "Tabs look: allergen note", kind: "textarea" },
  ]),
  "list-hours": form("Opening hours (from Lists)", "hours", [
    { key: "mediaId", label: "Media id", kind: "id" },
  ]),
  "list-people": form("People (from Lists)", "people"),
  "list-questions": form("Questions (from Lists)", "questions"),
  "list-numbers": form("Numbers (from Lists)", "numbers"),
  "list-timeline": form("Timeline (from Lists)", "timeline"),
  "list-steps": form("Steps (from Lists)", "steps"),
  "list-reviews": form("Reviews (from Lists)", "reviews"),
};
