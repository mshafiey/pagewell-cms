# @pagewell/samples

The sample sites an owner can try in the sandbox: `personal` (a blog) and `company`. Plain data, in
every language Pagewell supports. Core's sandbox loads a site and takes it out again; it gets the
content passed in, so core itself holds none (ADR 0071).

```ts
import { sampleStarter, startSandbox } from "@pagewell/core";
import { SAMPLES } from "@pagewell/samples";

const source = { sites: SAMPLES, files: platform.assets };
await startSandbox(deps, owner, "company", source);
await setupSite(deps, owner, input, sampleStarter(source)); // the first setup, with sample content
```

`@pagewell/server` does this for every site, so a project does not import this package itself.

## Exports (`.`)

| Export    | What it does                                                                          |
| --------- | ------------------------------------------------------------------------------------- |
| `SAMPLES` | One `Sample` per template: look, business profile, posts, pages, lists, menus, photos |

## Rules

- The types and the placeholder ids (`photoRef`, `categoryRef`, `listRef`) come from
  `@pagewell/core/sandbox`. Rows live in `lists`, shown by `list-*` blocks (ADR 0022).
- The photos are not here: `SamplePhoto.file` names a WebP file that the site ships and core reads
  through the `Assets` port. A missing file leaves the photo out.
- Made-up names, businesses and addresses only. No sample for one kind of business: a plugin ships its
  own (`ctx.samples`, ADR 0037).
- A new block needs a sample here, on some page in every language: a test checks it.
- The built package stays under its gzip budget (`pagewell.gzipBudget`, `pnpm size`).
