# Rules for AI agents in this project

This folder is one Pagewell site. The CMS itself comes from the `@pagewell/*` npm packages; this
folder holds only the config (`pagewell.config.ts`), these rules and the owner's own code.
`platform` in `pagewell.config.ts` says where the site runs.

These rules are strict. When a task needs something they forbid, stop and ask the person.

## Commands

| Command                      | What it does                                           | May an AI run it?      |
| ---------------------------- | ------------------------------------------------------ | ---------------------- |
| `npm run dev`                | Runs the site, `/admin` and `/mcp` on this computer    | Yes                    |
| `npx pagewell doctor --json` | Says which settings are `set` or `missing` (no values) | Yes                    |
| `npx pagewell migrate`       | Applies pending database migrations                    | Yes, locally only      |
| `npx pagewell setup-link`    | Prints a one-time link to make the owner account       | Only when asked        |
| `npx pagewell import <file>` | Fills an empty site from an export file                | Only when asked        |
| `npm start`                  | Runs the site on a host, in production mode            | No: the person runs it |
| `npx pagewell reset-owner`   | A link to set a new owner password                     | No: the person runs it |
| `npm install <package>`      | Adds a dependency                                      | Ask the person first   |
| Any deploy                   | Puts the site online                                   | Ask the person first   |

## Where things go

- Site-wide settings: `pagewell.config.ts`. Never a secret: secrets come from the environment.
- Content (pages, posts, menus, photos): through the admin or the site's MCP server, never files.
- Never edit `node_modules/` or the `@pagewell/*` packages.

## Allowed

- Change `pagewell.config.ts`, write plugins and their tests, run the commands marked "Yes" above.
- Write **drafts** through the site's MCP server (`/mcp`). A person reviews and publishes them.

## Not allowed

- Read, print, copy or edit `.env` or any `.env.*` file except `.env.example`. They hold secrets.
- Put a secret (key, password, token, setup or reset link) in a file, a commit or a message.
  When a secret is needed, tell the person its **name** and let them set it.
- Print environment variables (`env`, `printenv`, `echo $NAME`) or read `data/` (the database,
  media and backups) directly. Use the admin, MCP or the `pagewell` commands.
- Publish, unpublish, delete content or change site settings. MCP allows drafts only, by design;
  never look for a way around that.
- Deploy, install or remove packages, or change `platform` without the person saying yes.
- Store or show raw HTML from users.

## Before you say "done"

1. `npm run dev` starts without an error.
2. `npx pagewell doctor` has no new `missing` line you caused.
3. Tell the person in a few lines what changed and what they must do (for example, set a secret).
