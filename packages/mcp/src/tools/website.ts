import { changeWebsite, checkWebsite, getSitePart, getWebsiteMap, undoOwnAiStep } from "@pagewell/core";
import {
  McpChangeWebsiteInputSchema,
  McpEmptyInputSchema,
  McpGetWebsiteInputSchema,
  McpUndoWebsiteInputSchema,
  SITE_CHANGE_PARTS_MAX,
  SITE_CHANGES_MAX,
} from "@pagewell/schemas";
import { type McpCall, type McpTool, tool } from "../tool.js";

// The AI reads and changes the whole website, in the owner's test preview only (ADR 0021). No tool here
// applies, keeps, goes back, redoes or throws away: the owner does that in "Edit my website". The AI takes
// back only its own newest step.

export const IN_PREVIEW =
  "Nothing visitors see is changed yet. Give the owner the editorUrl: the change is in their test preview, where they see it on the site, undo it or apply it.";

const inPreview = (call: McpCall) => ({
  state: "in_test_preview",
  editorUrl: `${call.adminUrl}/edit`,
  tellTheOwner: IN_PREVIEW,
});

const MAP =
  "Parts: look, texts (site name, slogan, address, phone per language), theme, menu:<place>:<language>, page:<id>, list:<id>. `state`: live, changed, new or removed in the test preview.";

const OPS = `Each change is one \`op\`: set_theme (the whole theme: its name and every file, templates and theme.css; read get_site_data first); set_theme_files (a theme fix: only the files that change, the others stay); set_look; set_texts; add_page, set_page (title or slug of one language), replace_page, remove_page; add_section, set_section (one field by \`path\`), move_section, remove_section; add_menu_item, set_menu_item, move_menu_item, remove_menu_item, set_menu (the whole list); add_list, set_list, hide_list, copy_list, remove_list; add_list_entry, set_list_entry, hide_list_entry, copy_list_entry, move_list_entry, remove_list_entry. A new page, section, list or entry may get your own \`id\`, so a later change of the same call can name it.`;

export const WEBSITE_TOOLS: McpTool[] = [
  tool({
    name: "get_website",
    readOnly: true,
    description: `Read the website as the owner's test preview shows it. No \`part\`: a short map (languages, look, menus, pages with titles and slugs, lists, what is changed). With \`part\` (a key from the map): that part's whole data. ${MAP}`,
    input: McpGetWebsiteInputSchema,
    handler: async ({ part }, { deps, actor }) => {
      if (!part) return getWebsiteMap(deps, actor);
      const { key, rev, data, changed } = await getSitePart(deps, actor, part);
      return { key, rev, changed, data };
    },
  }),
  tool({
    name: "change_website",
    description: `Change the website in the owner's test preview: visitors see nothing until the owner applies it in "Edit my website". Send \`changes\`: 1 to ${SITE_CHANGES_MAX}, in order, all or nothing (one bad change and nothing is saved), touching at most ${SITE_CHANGE_PARTS_MAX} parts (a new page or list is a part). They become one step the owner can undo. Read the part first (get_website): a part whose state is changed, new or removed needs its \`rev\` in \`seen\` (\`{ "<part key>": "<rev>" }\`; the answer's \`seen\` has the new ones), else the call is refused and you read it again. ${OPS} Rows of prices, hours, people, questions, numbers, timeline, steps or reviews: make a list (add_list, add_list_entry) and show it with a \`list-<type>\` section (data \`{ "listId": … }\`). Answers with the step, what changed, what is still empty and the editorUrl.`,
    input: McpChangeWebsiteInputSchema,
    handler: async (input, call) => ({
      ...(await changeWebsite(call.deps, call.actor, input)),
      ...inPreview(call),
    }),
  }),
  tool({
    name: "check_website",
    readOnly: true,
    description:
      'The owner\'s Check of "Edit my website", per language: no home page yet (id `home`: send a draft page with submit_for_review and `makeHome: true`), lists with nothing in them or shown by no section, pages that are not in the language yet, and pages (not the home page) that no main or footer menu link opens. The owner sees the same list there. Run it after you build or change the website; fix what you can, tell the owner the rest.',
    input: McpEmptyInputSchema,
    handler: async (_input, call) => ({ checks: await checkWebsite(call.deps, call.actor) }),
  }),
  tool({
    name: "undo_my_change",
    description:
      "Take back your own last change of the test preview: send the `step` your change_website answered. Only while it is the newest step; a person's change, or yours with a newer one after it, is refused: the owner undoes it in Edit my website.",
    input: McpUndoWebsiteInputSchema,
    handler: async ({ step }, call) => {
      await undoOwnAiStep(call.deps, call.actor, step);
      return { undone: step, ...inPreview(call) };
    },
  }),
];
