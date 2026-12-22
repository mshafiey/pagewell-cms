# @pagewell/assets

The files a Pagewell site serves as they are, next to the pages the server renders:

| Path                 | What it is                                                                          |
| -------------------- | ----------------------------------------------------------------------------------- |
| `site/ui.js`         | Small clicks on live pages: copy buttons, click-to-load players (`/ui.js`)          |
| `site/forms.js`      | The visitor forms: bot check (Cloudflare Turnstile) and the JSON post (`/forms.js`) |
| `site/favicon.svg`   | A plain grey mark, the site's icon until the project has its own (`/favicon.svg`)   |
| `site/fonts/*.woff2` | The self-hosted fonts of the site looks (`/fonts/<name>.woff2`)                     |

```ts
import { ASSETS_DIR } from "@pagewell/assets"; // absolute path of the `site/` folder
```

`pagewell dev` serves this folder and `pagewell build` copies it to `public/` for Cloudflare. In both,
a file in the project's own `assets/` folder wins over the one with the same name here (ADR 0076). So a
site gets its own icon with `assets/favicon.svg`.

Sample photos are not included, to keep this package small: the sample sites start without pictures.
A project can add photos under `assets/samples/`, and a plugin's under `assets/samples/<plugin id>/`
(ADR 0066); use only photos whose licence allows it.

## Licences

The scripts are AGPL-3.0-only, like the rest of Pagewell. The fonts are under the SIL Open Font
License 1.1: see `site/fonts/README.md` for each font's copyright and `site/fonts/OFL.txt` for the
licence text.
