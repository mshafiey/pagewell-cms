# Security policy

## Reporting a problem

Please **do not** open a public issue, discussion or pull request for a security problem.

Report it privately through GitHub:
[Report a vulnerability](https://github.com/mshafiey/pagewell-cms/security/advisories/new)
(the "Security" tab → "Report a vulnerability").

Please include:

- the package and version, and the adapter (Node or Cloudflare);
- what an attacker can do, and the steps to reproduce it;
- a proof of concept if you have one. Do not use real people's data.

## What to expect

- We confirm that we received your report within 7 days.
- We keep you informed while we work on a fix, and we credit you in the advisory unless
  you ask us not to.
- Please give us reasonable time to release a fix before you share details publicly.

## Supported versions

Pagewell is in early development and no version is released yet. Once packages are
published, security fixes go into the latest `0.x` minor release only.

## Scope

In scope: the code in this repository and the `@pagewell/*` packages built from it.
Out of scope: sites built with Pagewell and their hosting setup, unless the problem is in
Pagewell itself.

## Secrets

This repository never contains secrets. If you find something that looks like a real key or
token, report it the same way.
