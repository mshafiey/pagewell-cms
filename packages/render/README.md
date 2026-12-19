# @pagewell/render

Pure HTML rendering for Pagewell: rich text to safe HTML, Markdown in and out, and the
logic-less theme template engine with its safety checks. No database, no HTTP, no Node or
Worker APIs, so the server and the admin preview use the same code. Depends only on
`@pagewell/schemas`.

```ts
import { checkTheme, markdownToDoc, parseTemplate, renderRichText, renderTemplate } from "@pagewell/render";

const { doc, warnings } = markdownToDoc("## Hello\n\nSome **bold** text."); // never HTML
renderRichText(doc); // '<h2 id="h-hello" dir="auto">Hello</h2><p dir="auto">Some <strong>bold</strong> text.</p>'
renderTemplate(parseTemplate("<h1>{{title}}</h1>"), { title: "<b>" }); // "<h1>&lt;b&gt;</h1>"
checkTheme({ "page.html": "<script></script>" }); // issues: missing files, <script> not allowed
```

## Exports (`.`)

| Export                                                         | What it does                                                                                                                                              |
| -------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `renderRichText(doc, options?)`                                | Rich text JSON → HTML. Unknown nodes, marks and attributes are dropped; all text is escaped; links and media URLs are checked again                       |
| `RenderOptions`, `RenderMedia`, `PartLabels`, `EmbedLabels`    | Resolved media by id, heading id prefix and callback (table of contents), words for post parts and click-to-load players                                  |
| `markdownToDoc(markdown)`                                      | Markdown → rich text JSON and warnings. What it cannot read (tables, HTML, bad links) stays plain text with a warning, never an error                     |
| `docToMarkdown(doc)`                                           | Rich text JSON → Markdown for the AI to read, and warnings for parts Markdown cannot say                                                                  |
| `parseTemplate(src)`, `renderTemplate(t, data, parts?, each?)` | A Mustache subset: `{{field}}`, `{{#list}}`, `{{^empty}}`, `{{>part}}`, `{{! note }}`. Values are escaped; only fields ending in `Html` print as they are |
| `Template`, `Parts`, `EachItem`, `TemplateError`               | Parsed template, named parts, a hook per repeated item (the editor's preview), parse errors with their position                                           |
| `MAX_PART_DEPTH`, `MAX_PART_USES`                              | CPU limits: how deep parts nest and how often one page may use them                                                                                       |
| `checkTheme(files, sectionKinds?)`, `PLATFORM_PARTS`           | Every problem of a theme: missing files, templates that do not parse, markup or CSS that is not allowed, parts that name no file                          |

## Rules

- Output is built from escaped strings only. Raw user HTML is never accepted or printed.
- Every attribute is checked again at render time, so a row that skipped the schema still
  renders safely.
- Text blocks get `dir="auto"`; code gets `dir="ltr"`. Heading ids keep letters of any
  script.
- A theme may use only allow-listed tags and attributes. Links go to the site, http(s),
  mail or phone; files load only from the site's own `/media/` and `/fonts/`. Theme CSS has
  no `@import`, no script and no outside `url()`.
- Markdown parsing is linear on hostile input and stops making nodes past the schema's
  limit.
