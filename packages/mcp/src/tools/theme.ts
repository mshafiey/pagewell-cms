import { getTheme } from "@pagewell/core";
import { McpGetThemeInputSchema } from "@pagewell/schemas";
import { type McpTool, tool } from "../tool.js";

// The AI reads the theme. It saves one with `change_website` (`set_theme`, into the test preview only) and
// shows it with `preview_theme`; a person applies it. There is no apply tool.

const ABOUT =
  "Read the website's theme: the test preview's draft, else the live one (`state`: draft, live or none). A theme is files: layout.html (the body of every page, with {{>body}}), page.html, post.html, category.html, search.html, not-found.html, optional home.html, section-<kind>.html per kind of section (draw a page's sections with {{#page.sections}}{{>section}}{{/page.sections}}: each by its kind), other parts, and theme.css. A photo (a section's `photo`, a post's `cover`): {{>pw.picture}} at the width of the page, {{>pw.pictureHalf}} beside a text, {{>pw.pictureCard}} in a grid of cards, {{>pw.pictureSmall}} in a long list, so a visitor loads a copy of that size and not the full photo. Use the brand, never fixed colours or fonts: the logo with {{>pw.logo}}, `{{brand.colours.accent}}` and the CSS variables --brand-background, --brand-ink, --brand-accent, --brand-accent-text, --brand-accent-fill, --brand-font-heading, --brand-font-body, --brand-heading-weight, --brand-radius; numbers made by CSS: counter(n, var(--brand-digits)); change the brand with set_look. Forms, charts and video or audio players are drawn by the server: print a section's {{formHtml}}, {{chartHtml}} or {{embedHtml}}, and an app's item page (item-<base>.html) its {{item.formHtml}} (styled already, your CSS may change it); post sections get {{posts}}, a list section its {{list}}, every page the opening {{hours}}. Fixed texts print with {{words.<key>}} in the page's language (`get_site_data` lists Pagewell's own `words`); the theme's own texts (\"Read more\", a footer line) go in optional words.json: `{ \"<key>\": { \"<language>\": \"text\" } }`, a text in every language of the site, plain text only, at most 50 keys; a theme word wins over Pagewell's word of the same key, and a language it lacks shows Pagewell's word or nothing. `theme.words` lists them. `issues`: errors (the theme cannot be saved) and notes, like a kind of section the site uses without its section file. `plugins` (only when the site's plugins add any): their section kinds in `blocks` (fields and sample data; the plugin draws them until the theme has its own section-<kind>.html) and their ready themes in `themes` (only a person puts one in the test preview, from the admin: tell the owner). `files: true` adds every file's code. Save with change_website: set_theme_files for a fix (only the changed files), set_theme for a whole theme; then call preview_theme.";

export const THEME_TOOLS: McpTool[] = [
  tool({
    name: "get_theme",
    readOnly: true,
    description: ABOUT,
    input: McpGetThemeInputSchema,
    handler: ({ files }, { deps, actor }) => getTheme(deps, actor, files === true),
  }),
];
