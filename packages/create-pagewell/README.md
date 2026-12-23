# create-pagewell

Makes a new Pagewell site:

```sh
npm create pagewell@latest my-site
cd my-site
npm run dev
```

The same works with `pnpm create pagewell`, `yarn create pagewell` and `bun create pagewell`.
It asks nothing, so a script or an AI agent can run it too. Node 22.18 or newer.

| Option                | What it does                                         |
| --------------------- | ---------------------------------------------------- |
| `--platform <name>`   | Where the site runs: `node` or `cloudflare`          |
| `--no-install`        | Write the files only; do not run the package manager |
| `--help`, `--version` |                                                      |

With npm, put options after `--`: `npm create pagewell@latest my-site -- --no-install`.

## What it writes

| File                     | Why                                                                       |
| ------------------------ | ------------------------------------------------------------------------- |
| `pagewell.config.ts`     | Where the site runs (`platform`) and its plugins. Never a secret          |
| `package.json`           | `npm run dev`; `@pagewell/*` pinned to this version                       |
| `AGENTS.md`, `CLAUDE.md` | Strict rules for AI agents: drafts only through MCP, never read `.env`    |
| `.claude/settings.json`  | The same rules as permissions: `.env*` and `data/` cannot be read         |
| `README.md`              | The commands, and the environment variables a deploy needs                |
| `.env.example`           | Names only                                                                |
| `.env`                   | One random `PAGEWELL_SECRET` for this computer; gitignored, never printed |
| `.gitignore`             | Keeps `.env*` and `data/` out of git                                      |

With `--platform cloudflare` it writes `wrangler.jsonc`, `src/worker.ts`, `.dev.vars.example` and a
local `.dev.vars` (one random `PAGEWELL_SECRET`) instead of the `.env` files, and the GitHub workflow
`.github/workflows/go-live.yml`: the owner puts the site online with it, also from a phone. See the generated
`README.md` for the Cloudflare resources and secrets.

The folder must be new or empty; otherwise nothing is written (exit 1). Wrong use exits 2.
