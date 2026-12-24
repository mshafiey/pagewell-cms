# @pagewell/admin

The Pagewell admin panel: an Angular app, shipped prebuilt as static files in `dist/`. An adapter
serves them at `/admin`; the app talks only HTTP to the admin API (`/api/admin`) with the session
cookie. It never imports core (ADR 0028).

`@pagewell/adapter-node` serves it from the installed package; nothing to set up.

## Screens

| Path                            | Screen                                                                                                                |
| ------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `/admin/setup#token=…`          | First owner from the one-time setup link; recovery codes shown once                                                   |
| `/admin/login`                  | Password or a link by email, then the authenticator code or the passkey when the account has one                      |
| `/admin/setup`                  | Without a link: "Send me the setup link", when the site has the owner's address                                       |
| `/admin/login/forgot`           | Asks for a reset link by email                                                                                        |
| `/admin/login/link`             | The page of a one-time sign-in link                                                                                   |
| `/admin/login/set-password`     | The page of an invite link and a reset link                                                                           |
| `/admin/login/recovery`         | A new password with a recovery code                                                                                   |
| `/admin/`                       | Your site: its four parts, what waits, recent activity; the owner sets up an empty site or stops the sample           |
| `/admin/edit`                   | Edit my website: what changed, what is missing, the preview, change the sections by hand, Apply, undo, go back        |
| `/admin/pages`                  | Every page with its state; the home page is marked                                                                    |
| `/admin/pages/:id`              | Title, address and search summary of a page; publish, take offline, "Make this the home page"                         |
| `/admin/pages/trash`            | Pages in the trash: put back or delete for good                                                                       |
| `/admin/approvals`              | What waits for a person: read the changes, see the page, tick the home page, approve or send back                     |
| `/admin/posts`                  | The posts by state, words, category, writer and language; "Write a new post"                                          |
| `/admin/posts/:id`              | The post editor: words, photos, videos, cover, category and tags, preview links, publish now or later, older versions |
| `/admin/posts/trash`            | Posts in the trash: put back or delete for good                                                                       |
| `/admin/messages`               | What visitors sent: contact messages and newsletter sign-ups; mark as done, delete                                    |
| `/admin/business`               | Business and voice: the live profile, and the AI's draft to answer                                                    |
| `/admin/business/edit`          | Change the AI's draft, or without one the live profile, by hand                                                       |
| `/admin/apps`                   | The apps (plugins) of the site: what each is, turn on, turn off (owners and admins)                                   |
| `/admin/settings`               | The list of the screens below, each for the people who may use it                                                     |
| `/admin/settings/site`          | Name, slogan, address and phone per language; the languages and the main one                                          |
| `/admin/settings/menus`         | The top and bottom menu in each language, two levels                                                                  |
| `/admin/settings/categories`    | Categories (one under another) and tags, with their names in each language                                            |
| `/admin/settings/old-addresses` | Where visitors of an old address are sent now (redirects)                                                             |
| `/admin/settings/search`        | Ownership codes of Google and Bing; what AI may read                                                                  |
| `/admin/settings/people`        | Invite people, their roles, remove access and give it back                                                            |
| `/admin/account`                | My account, for every role: name, password, authenticator app, passkeys, recovery codes, sessions, AI apps            |
| `/admin/settings/copy`          | Download everything in one `pagewell-export` file                                                                     |
| `/admin/webhook`                | The signed webhook: address, secret shown once, new secret, remove                                                    |

## Develop

```sh
pnpm --filter @pagewell/admin build   # dist/ (Angular CLI, production)
pnpm build && pnpm test:e2e           # the screens end to end on adapter-node
```

The admin uses TypeScript 6.0 for the Angular compiler; the other packages use TypeScript 7.
Styles (ADR 0094): `src/styles.css` has the colours for light and dark and the look of cards, fields,
buttons and tables; `src/app/shared/` has the icon, tile, empty state and filter buttons. Use these
before new CSS. Logical properties only (`margin-inline-start`, `padding-block`), so right-to-left
sites work. The menu is one list, `src/app/shell/nav.ts`. The UI text is English.
