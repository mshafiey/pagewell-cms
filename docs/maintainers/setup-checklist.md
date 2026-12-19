# Maintainer setup checklist

One-time steps that need the owner's GitHub or npm account. An AI agent can prepare files,
but it does not change these settings.

## Before the repo goes public

- [ ] Read `CLA.md` and decide its final text (it is a draft; this is a legal choice).
- [ ] Publish the final CLA text as a public GitHub Gist. Keep `CLA.md` identical to it.
- [ ] Check the Code of Conduct contact line. If you prefer a dedicated contact address,
      put it in `CODE_OF_CONDUCT.md` and `SECURITY.md`.
- [ ] Make the repository public (Settings → General → Danger Zone).

## Repository settings (Settings → General)

- [ ] Description: "Pagewell: an MCP-first CMS core. Build your own CMS with npm."
- [ ] Pull requests: allow **squash merging** only; default message "Pull request title and description".
- [ ] Turn on "Automatically delete head branches".
- [ ] Turn off the wiki and projects unless they are used.

## Security (Settings → Advanced Security)

- [ ] Private vulnerability reporting: on.
- [ ] Dependency graph and Dependabot alerts: on. Dependabot security updates: on.
- [ ] Secret scanning and push protection: on.
- [ ] Code scanning: CodeQL **default setup** (JavaScript/TypeScript and GitHub Actions).

## Branch ruleset

- [ ] Settings → Rules → Rulesets → New ruleset → Import a ruleset → `docs/maintainers/ruleset-main.json`.
- [ ] Check the status check names against a real PR run. The CI jobs report `check`, `build`,
      `pr-title` and `dependency-review`; the CLA check name comes from CLA Assistant.
- [ ] Test once: a direct push to `main` is refused.
- [ ] Raise "required approvals" to 1 when a second maintainer joins.

## Labels

Run from the repo root with the GitHub CLI signed in (safe to run again; `--force` updates):

```sh
node -e '
const { readFileSync } = require("node:fs");
const { execFileSync } = require("node:child_process");
const re = /name: "([^"]+)", color: "([^"]+)", description: "([^"]+)"/g;
for (const [, name, color, description] of readFileSync(".github/labels.yml", "utf8").matchAll(re)) {
  execFileSync("gh", ["label", "create", name, "--color", color, "--description", description, "--force"], { stdio: "inherit" });
}'
```

## CLA Assistant

- [ ] Sign in at cla-assistant.io with GitHub and install its GitHub App for this repository.
- [ ] Link the repository to the CLA Gist.
- [ ] Allow-list bots: `dependabot[bot]`, `github-actions[bot]`.
- [ ] Test once with a PR from a second account: the check stays red until the CLA is signed.

## npm (before the first release)

- [ ] Create the npm organization `pagewell` (free, public packages). Require 2FA for all members.
- [ ] For each package, add a trusted publisher on npmjs.com: this repository and the release workflow.
      If npm needs the package to exist first, publish a `0.0.0` placeholder once by hand with 2FA.
- [ ] Do not create an npm token for CI. Trusted publishing (OIDC) replaces it.

## After setup

- [ ] Add the OpenSSF Scorecard workflow and its README badge.
- [ ] Add the npm version badge once the first package is published.
