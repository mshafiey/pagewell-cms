# Make a website with Pagewell

From an empty folder to a site that is ready for a host. The site is content: you write no code.
You need Node 22.18 or newer, git and pnpm.

> Pagewell is not on npm yet, so step 1 uses a copy of this repository. The other steps stay the same later.

## 1. Make the project

Build Pagewell once, and make a project next to it:

```sh
git clone https://github.com/mshafiey/pagewell-cms.git
cd pagewell-cms
corepack enable
pnpm install
pnpm build
node packages/create-pagewell/dist/index.js ../my-site --no-install
```

Link the project to your copy and start it:

```sh
cd ../my-site
npm pkg delete "dependencies.@pagewell/adapter-node"
npm pkg set "dependencies.@pagewell/cli=file:../pagewell-cms/packages/cli"
npm install
npm run dev
```

**Today** `create-pagewell` writes the project (config, rules for AI agents, a `.env` with a random secret, a
README), but its package versions are not on npm: a plain `npm install` ends with a 404. That is why the two
`npm pkg` lines are there. **When the packages are on npm**, all of step 1 becomes:

```sh
npm create pagewell@latest my-site
cd my-site
npm run dev
```

Keep the `.env` file. A password works only with the secret it was made with.

## 2. First setup

1. Open the one-time link that `npm run dev` prints. Choose a user name and a password.
2. Save the recovery codes.
3. Answer the questions of **Set up your website** on the start page: its name, its languages, the kind of website, and
   whether you start with your own content or with a sample to look around. You cannot add your own content while the
   sample is on: stop it on the start page first.

Until your look is live, visitors read that the site is being built. You change all of this later under **Settings**:
name and address, languages, menus, categories, search and AI, people.

## 3. Connect your AI

Add `http://localhost:3000/mcp` to an AI app that runs on your computer and can use MCP servers. It opens a page of
your admin: press **Allow**. Then ask it to start; the tool `get_started` tells it what your site still needs.

The AI writes drafts only. It cannot publish, delete or change settings. You answer in two places:

| What the AI made                                            | Where you answer                                |
| ----------------------------------------------------------- | ----------------------------------------------- |
| Posts, new pages, categories                                | **Approvals**: approve or send back with a note |
| The business profile                                        | **Business and voice**                          |
| Look, theme, texts, menus, lists, pages in the test preview | **Edit my website**: look, then **Apply**       |

A good order: business profile, look and theme, pages and menus, home page, posts.

## 4. Look and theme

- **The look** is the accent colour, the background, the fonts, and light or dark. `change_website` sets it.
- **The theme** is a set of template files: `layout.html`, `page.html`, `post.html`, `category.html`, `search.html`,
  `not-found.html` and `theme.css`. Optional: `home.html`, one `section-<kind>.html` for each kind of section, parts
  that you use in several files, and `words.json` for your own words in each language.
- Templates have no code: scripts and `onclick` are refused. The AI reads the exact rules with `get_guide`.
- `set_theme` sends the whole theme, `set_theme_files` changes single files, `preview_theme` gives a private link.
- Use logical CSS (`margin-inline-start`, not `margin-left`), so that right-to-left languages work.

**The home page:** the AI sends a page with `makeHome: true`, and **Approvals** shows a tick for it. By hand it is
**Make this the home page** under **Pages**.

## 5. Check it

Ask the AI for `check_website` (missing parts) and `check_seo` (descriptions, alt texts). Then look yourself: every
page on a phone and a computer, in every language, the menu, the search and a wrong address.

Send yourself a message with the contact form too. It arrives under **Messages** in the admin; no email tells you about
it yet.

## 6. Plugins

A company or personal site needs none. To add one, install it, name it in the config and restart:

```ts
import { defineConfig } from "@pagewell/cli";
import { analytics } from "@pagewell/plugin-analytics";

export default defineConfig({ platform: "node", plugins: [analytics] });
```

Until the npm release: `npm install file:../pagewell-cms/plugins/analytics`. Then turn it on in the admin under
**Apps**; what the owner must know is in [its README](../plugins/analytics/README.md). To write your own, see [Build a plugin](../README.md#build-a-plugin).

## 7. Going live: what the site needs

- A host with Node 22.18 or newer that keeps files, and a reverse proxy with https in front of it.
- Its own secret, its public address, and Cloudflare Turnstile keys for the bot check. The project's `README.md`
  lists each setting. Set them on the host: `start` does not read `.env`.
- A data folder that stays between releases and has a backup: it holds the database and the photos.

```sh
npx pagewell doctor        # which settings are set or missing, never their values
npm start                  # stops and names every missing setting
npx pagewell setup-link    # the first time: the link to make the owner account
```

**On Cloudflare instead** (Workers, D1 and R2, in the free plan): make the project in step 1 with
`--platform cloudflare`. Its `README.md` has the steps to go live: with the GitHub workflow **go live**, which works from
a phone, or from your computer. A site that takes Pagewell from git calls the same workflow
([ADR 0084](adr/0084-go-live-from-github.md)).

Start the live site with an empty data folder, not with the one from your computer: a password from your computer
does not work with another secret. To take content along, see `pagewell import` in the
[CLI's README](../packages/cli/README.md).
