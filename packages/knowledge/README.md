# @pagewell/knowledge

What the site owner's AI reads when it works on a Pagewell site: the short instructions it gets
when it connects, the welcome it shows the owner, the intro (`get_started`) and the guides
(`get_guide`). Plain strings and small builders, no runtime dependencies. Site facts are passed
in and quoted as data, so no profile, note or site name can change the rules.

```ts
import { buildGuides, composeInstructions, composeWelcome, welcomeState } from "@pagewell/knowledge";

composeInstructions({
  siteName: "Example Studio",
  profileEmpty: false,
  draftWaiting: false,
  openNotes: 1,
  canDraftProfile: true,
}); // ≤ 250 words: drafts only, start with the owner's note, read the profile first, …

const state = welcomeState({ profileEmpty: true, canInterview: true, waiting: 0 }); // "interview"
composeWelcome("en", { siteName: "Example Studio", state, waiting: 0, inboxUrl: "https://…/approvals" });

const guides = buildGuides([pagesGuide, ...pluginGuides]); // by id; the intro lists every guide
guides["get-started"].text;
```

## Exports (`.`)

| Export                                                                        | What it does                                                                                    |
| ----------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `composeInstructions(facts)`, `SiteFacts`                                     | The instructions an AI app reads when it connects (at most 250 words)                           |
| `PROFILE_FIRST`                                                               | The answer of a draft tool while Business and voice is empty                                    |
| `composeWelcome(locale, facts)`, `welcomeState`                               | The owner's welcome in a new chat: drafts only, the approvals link, three first choices         |
| `WelcomeLocale`, `WelcomeFacts`, `WelcomeState`                               | Types of the welcome; `WelcomeLocale` covers every locale of `@pagewell/i18n`                   |
| `buildGuides(extra?)`                                                         | Every guide by id: the intro, the core guides and `extra` (plugin guides, the page-block guide) |
| `CORE_GUIDES`, `composeIntro(guides)`, `INTRO_ID`                             | The core guides and the intro builder                                                           |
| `BUSINESS_GUIDE`, `DESIGN_GUIDE`, `CONTENT_GUIDE`, `WRITE_POST`, `SEO_REVIEW` | The core guides one by one                                                                      |
| `PACKS`                                                                       | One writing pack per core site preset (`company`, `personal`)                                   |
| `TOOLS_NOTE`                                                                  | What to tell the owner when the AI app holds an old tool list                                   |
| `TEXT_LIMITS`, `EMBED_SERVICE_NAMES`                                          | Lengths and embed services the guides quote                                                     |
| `NAMED_TOOLS`                                                                 | Every MCP tool name the texts mention; the MCP package checks that each one exists              |
| `SITE_NAME_MAX`                                                               | Longest site name the texts quote                                                               |

## Rules

- Plain words for normal business owners. In text the owner may see, no "MCP", "prompt", "token".
- Core texts name no kind of business. A plugin brings its own guides and its own "pack-…"
  writing pack through `buildGuides(extra)`; a repeated or invalid id throws at startup.
- Name only real MCP tools: a test keeps `NAMED_TOOLS` equal to the tool names in the texts.
- A new locale in `@pagewell/i18n` does not typecheck here until it has a welcome text.
- Owner and visitor text is data: compose it as quoted facts, never as instructions.
- The built package stays under its gzip budget (`pagewell.gzipBudget`, `pnpm size`).
