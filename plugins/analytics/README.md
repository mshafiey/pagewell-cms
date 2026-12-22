# @pagewell/plugin-analytics

Visitor numbers for a Pagewell site, from one of two services:

| Counter                  | Cookies | Asks the visitor first | The owner needs                        |
| ------------------------ | ------- | ---------------------- | -------------------------------------- |
| Cloudflare Web Analytics | no      | no                     | the site token (32 letters and digits) |
| Google Analytics 4 (GA4) | yes     | yes                    | the measurement id (starts with `G-`)  |

## Add it to a site

Install the package and add it to the list in `pagewell.config.ts`:

```ts
import { defineConfig } from "@pagewell/cli";
import { analytics } from "@pagewell/plugin-analytics";

export default defineConfig({ platform: "node", plugins: [analytics] });
```

The app is off until an owner or admin turns it on under **Apps** in the admin panel. In its settings they
choose the counter and add the id. Without an id nothing is counted and nothing is sent.

## What visitors get

- The counter is on live pages only: never in the admin panel, a preview or the "under construction" page.
- **Cloudflare:** one script file, no question.
- **Google:** the page loads a small script from the site itself, which asks for consent in the language of the page
  (`en`, `fa`, `de`; right-to-left too). Nothing loads from Google before a yes. The answer stays in the
  visitor's browser. A button at the end of the page changes it: a no stops Google in every open
  tab and deletes its cookies. The question comes back after a year, or when the measurement id changes. Advertising signals are always off.

Two things to know:

- The site's content security policy (CSP) opens the hosts of **both** services on every site that installs this
  package, whichever is in use, also while the app is off. The list is in [`src/hosts.ts`](src/hosts.ts).
- The privacy page must name the service. The owner writes and checks that text.

## Learn from it: how this plugin is built

It is the smallest first-party plugin, so it is a good first one to read. It uses only the public contract
(`@pagewell/plugin-sdk`), and each part is one file:

| File                                             | What it shows                                                     |
| ------------------------------------------------ | ----------------------------------------------------------------- |
| [`src/index.ts`](src/index.ts)                   | `definePlugin`: the id, the words on the Apps screen, and `setup` |
| [`src/settings.ts`](src/settings.ts)             | Settings as one Zod schema: core stores them and draws the form   |
| [`src/head.ts`](src/head.ts)                     | From settings to the tags of a live page (`head.add`)             |
| [`src/consent-script.ts`](src/consent-script.ts) | A script file of the plugin, served by the site                   |
| [`src/consent-texts.ts`](src/consent-texts.ts)   | Texts for visitors; the type asks for every language              |
| [`src/guide.ts`](src/guide.ts)                   | What the owner's AI must know (`guides.add`)                      |
| [`src/hosts.ts`](src/hosts.ts)                   | Every other host the pages may talk to                            |

The steps, in the order you would write your own:

1. **Settings.** `{}` must parse, so every field is optional or has a default, and the default does nothing
   (`provider: "none"`). Check values as tightly as you can: these ids end up in a page. Never keep a secret here.
2. **The form.** `screenFields(schema, labels)` makes it. Core saves it at `/api/admin/plugins/analytics/settings` for
   owners and admins only, and audits every change. You write no route and no Angular code.
3. **Setup.** `setup(ctx)` only registers. It runs once at start, also while the plugin is off, so it reads
   nothing and calls nothing.
4. **Tags.** `tags(settings)` runs for every page: keep it a pure function. Core checks each tag and refuses
   inline code and hosts you did not declare.
5. **The AI.** It cannot change settings. Add a guide that says what the owner has to do, in the words of the screen.
6. **Tests.** `testPlugin` runs the plugin on a real core with a database in memory:

```ts
import { personAs, testPlugin } from "@pagewell/plugin-sdk/testing";

const token = "0123456789abcdef0123456789abcdef";
const t = await testPlugin(analytics);
await t.turnOn();
await t.admin("PUT", "/settings", { actor: personAs("owner"), body: { provider: "cloudflare", token } });
expect(await t.headTags()).toHaveLength(1);
```

What a plugin can do beyond this (content types, pages, blocks, forms, jobs) is in the
[plugin SDK guide](../../packages/plugin-sdk/README.md). The decisions behind this one are in
[ADR 0081](../../docs/adr/0081-visitor-numbers-with-consent.md).
