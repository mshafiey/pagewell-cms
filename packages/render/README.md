# @pagewell/render

Pure HTML rendering for Pagewell: rich text to safe HTML, Markdown in and out, the
logic-less theme template engine with its safety checks, and the themed page renderer. No
database, no HTTP, no Node or Worker APIs, so the server and the admin preview use the same
code. Depends only on `@pagewell/schemas` and `@pagewell/i18n`.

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
| `checkTheme(files, sectionKinds?)`, `PLATFORM_PARTS`           | Every problem of a theme: missing files, templates that do not parse, markup or CSS that is not allowed, parts that name no file, a bad `words.json`      |

## Page renderer

The caller reads published rows (core's public read side) and hands them in; the renderer makes
the route's site data and the whole HTML document with the site's theme (ADR 0023).

```ts
import { pageData, platformData, renderPage, STARTER_LIVE } from "@pagewell/render";

const data = { ...pageData(site, page, newestPosts), pw: platformData(site.ctx, "/en/search/") };
renderPage(STARTER_LIVE, site, { title: page.title, path: page.url }, "home", data);
```

| Export                                                                                                    | What it does                                                                                                     |
| --------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `renderPage(theme, site, seo, type, data, each?)`, `LiveTheme`                                            | The whole document: head (SEO, brand CSS, platform CSS, `theme.css`) and the theme's `layout.html` for the route |
| `renderUnderConstruction(ctx, seo)`                                                                       | The page of a site without a theme yet                                                                           |
| `STARTER_THEME`, `STARTER_LIVE`                                                                           | The starter theme: plain theme files with a part for every kind of section                                       |
| `siteBase`, `pageData`, `postRouteData`, `categoryRouteData`                                              | The site data a theme sees for each route, from a `SiteView` and the rows read for it                            |
| `postsWanted`, `isDrawn`, `SectionMore`                                                                   | Which newest posts a page's post sections need, so the caller reads them once                                    |
| `cardOf`, `postData`, `listsData`, `sectionsData`, `showList`                                             | Rows as cards, posts, lists and sections; rich text becomes `<field>Html`, raw-looking keys are dropped          |
| `PLATFORM_TEMPLATES`, `platformData`, `PLATFORM_CSS`                                                      | The `pw.*` parts (languages, pager, picture, logo, search, contact form) and their CSS                           |
| `siteMap`, `routeData`, `PostBody`                                                                        | The whole-site data in pieces an AI chat can hold                                                                |
| `brandCss`, `brandData`, `pageColours`, `SETS`, `FONTS`, `fontFiles`, `ALL_FONT_FILES`                    | The brand as CSS variables and data; self-hosted fonts only                                                      |
| `mark`, `placeMarks`, `plain`, `markPhoto`, `sectionWrapper`, `hiddenIds`, `editorExtras`, `withFirstAdd` | Pick mode: every part of the editor's preview carries its address in `data-r`                                    |
| `href`, `mediaUrl`                                                                                        | The address rules of the public site                                                                             |
| `mediaSrcset`, `PHOTO_SIZES`                                                                              | `srcset` from a photo's stored smaller copies, and the one `sizes` value (ADR 0040)                              |
| `UI`, `themeWords`, `NO_SCRIPTS`                                                                          | Fixed words per language, the words themes get as `{{words.*}}`, and the CSP tag for preview frames              |
| `readThemeWords`, `themeWordsIn`                                                                          | A theme's own `words.json` (ADR 0060) and its words in one language, added to `{{words.*}}` by `renderPage`      |
| `RenderContext`, `SiteView`, `SiteCategory`, `CardRow`, `PostCard`, `MediaRef`, `NavLink`, `Seo`          | The plain data the caller hands in                                                                               |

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
- The page renderer prints values through its own tag: every value is escaped unless it is
  markup the renderer made. Owner and AI words never sit under a key ending in `Html`.
