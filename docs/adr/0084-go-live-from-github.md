# 0084 The owner puts a Cloudflare site online from GitHub

- Status: accepted
- Date: 2026-12-23

## Context

A first deploy to Cloudflare needs a database, a bucket, a key-value store, a bot check, two secrets and a first owner
account. An owner with only a phone has no terminal and no Wrangler. One site solved this with a script and a workflow of
its own. Every site needs the same, so it belongs here. Two kinds of sites exist: made by `create-pagewell` with npm
packages, and repos that take a commit of this one from git, built with pnpm.

## Options

How the parts get there:

1. The owner makes each part in the dashboard and copies ids and secrets to GitHub.
2. A workflow makes the missing parts with one token that the owner saves in GitHub.
3. Cloudflare's own builds. They make neither the bot check nor the first owner.

How a site from git gets the workflow:

- A. A copy in each repo. A security fix must then reach every copy.
- B. A composite action. The caller keeps the job, and with it the guards (owner, `main`, private repo): one can be
  forgotten.
- C. A reusable workflow here. The guards, the pinned actions and the order of the steps come with it.

## Decision

Option 2, and C for sites from git.

- **`pagewell cloudflare-setup --secrets-file <path>`** finds each part by the name in `wrangler.jsonc` and makes only what
  is missing. It never changes or deletes one. It fills in `wrangler.jsonc`, a file of git, so it runs only in a GitHub
  workflow, where the checkout is thrown away.
- **The only secret in GitHub is `CLOUDFLARE_API_TOKEN`.** `PAGEWELL_SECRET` is random, made at the first deploy, and lives
  on Cloudflare only. When the command cannot see whether it is there, it stops: a new one would end every password.
  A later deploy does not send it: `wrangler deploy --secrets-file` keeps the secrets that are not in the file (4.176.0).
- **The Worker keeps the name of its repo** (`SITE_REPO`). The command stops when a Worker of that name has another one
  or none. The bucket must be `<name>-media`, so a renamed site never gets the photos of the old one.
- **The workflow** is started by hand, by the owner of the repo, from `main`, in a private repo. `first login` prints the
  one-time link in the log: it works once, for 30 minutes, while the site has no owner. There is no such action for a
  password reset: that link would open a site that is in use.
- **The template has the whole workflow**: the project of an owner depends on npm packages, not on this repo. A test
  keeps its job equal to the one here.
- **A site from git calls it, pinned to a full commit**, because the token passes through it. A branch or a tag can move.
  Use the same commit as the pin of the core. The secret is passed by name, never with `secrets: inherit`.

```yaml
name: go live
on:
  workflow_dispatch:
    inputs:
      action: { type: choice, options: [deploy, first login], default: deploy }
permissions: {}
jobs:
  go-live:
    permissions: { contents: read }
    uses: mshafiey/pagewell-cms/.github/workflows/go-live.yml@<full commit id>
    with:
      action: ${{ inputs.action }}
      # directory: site   when wrangler.jsonc is not in the root of the repo
    secrets:
      CLOUDFLARE_API_TOKEN: ${{ secrets.CLOUDFLARE_API_TOKEN }}
```

Such a repo needs `build` in its root `package.json`, `@pagewell/cli` and `wrangler` as dependencies of the folder of the
site, and the `wrangler.jsonc` of the template with its empty values.

## Consequences

- Whoever can push to a site's repo can use the token. The owner stays the only one with write access, and each
  Cloudflare account gets a token of its own.
- The owner check compares two user names, so a repo of a GitHub organization cannot use the workflow yet.
- The log shows the first login link to everyone who can read the repo. So the owner adds no other people to it until the
  owner account exists.
- The site's name must be new in the account: a database, bucket or KV namespace that has it already is taken as the
  site's own. Only the Worker says whose it is.
- The address is `<name>.<account>.workers.dev`. The workflow does not know an own domain yet.
- A site that was deployed by hand has no `SITE_REPO`, and a renamed repo has the old one: the workflow refuses both until
  the owner sets this variable of the Worker in the dashboard.
- To start again from nothing, delete the Worker and the database. With the database alone left, old passwords fail.
- An update of a pinned action must go in both workflow files; the test says so.
