# @pagewell/cli

The `pagewell` command for a Pagewell project (made by `create-pagewell`). It reads
`pagewell.config.ts` from the current folder and its settings from the environment and `.env`.

| Command                                  | What it does                                                                                                    |
| ---------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `pagewell dev [--port n]`                | The site, `/admin` and `/mcp` on `http://localhost:3000`; while there is no owner, prints a one-time setup link |
| `pagewell doctor [--json]`               | What a deploy needs: each setting is only `set` or `missing`, never a value; exit 1 while one is missing        |
| `pagewell migrate`                       | Applies pending core and plugin migrations                                                                      |
| `pagewell jobs run`                      | Runs the background jobs once, for a host that schedules them itself                                            |
| `pagewell setup-link`                    | A new one-time link (30 minutes) to make the owner account, while there is none                                 |
| `pagewell reset-owner [--username name]` | The hosting reset: a one-time link (15 minutes) to set a new owner password; using it ends every session        |

`--debug` shows the stack of an unexpected error. Exit codes: 0 done, 1 could not do it (the
message says why and what to run), 2 wrong use.

## Settings

| Name                | Required for a deploy | Default                   |
| ------------------- | --------------------- | ------------------------- |
| `PAGEWELL_SECRET`   | yes                   | local: random per run     |
| `PUBLIC_URL`        | yes                   | `http://localhost:<port>` |
| `PORT`              | no                    | `3000`                    |
| `PAGEWELL_DATA_DIR` | no                    | `./data`                  |

With `NODE_ENV=production`, commands use `PUBLIC_URL` for links and refuse to run while a required
setting is missing. `dev` always runs locally.

## Config

```ts
import { defineConfig } from "@pagewell/cli";

export default defineConfig({ platform: "node", plugins: [] });
```

Node runs the `.ts` file by stripping its types (Node 22.18+). The command checks it with Zod.
