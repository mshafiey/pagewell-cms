import { type Block, embedFromLink, embedPlayer } from "@pagewell/schemas";
import { renderPlayer } from "../internal/embed-player.js";
import { type Html, html, raw, toHtml } from "../internal/html.js";
import { type Parts, parseTemplate } from "../theme-engine.js";
import { chartFigure } from "./chart.js";
import { contactForm, hasTopics, newsletterForm, recommendForm, topicForm } from "./forms.js";
import type { RenderContext } from "./types.js";
import { PHOTO_SIZES } from "./urls.js";
import { UI } from "./words.js";

// What the platform draws for a theme: what needs the server (forms with their script and keys, the
// chart, players of other sites) or is easy to get wrong (language links, page numbers, a photo with
// its size). Our own templates and markup with escaped words, so they may do what a theme may not.

// Smaller copies when stored (`srcset`), so a phone loads a small file; else the original alone.
const IMG = `<img src="{{url}}"{{#srcset}} srcset="{{srcset}}" sizes="${PHOTO_SIZES}"{{/srcset}} alt="{{alt}}"{{#width}} width="{{width}}"{{/width}}{{#height}} height="{{height}}"{{/height}} loading="lazy" decoding="async">`;

const SOURCES: Record<string, string> = {
  // A named group, not a `nav`: a theme may show it in the header and the footer, and two landmarks of one name clash.
  "pw.languages":
    '<div class="pw-languages" role="group" aria-label="{{words.language}}">{{#locales}}<a href="{{switch.url}}" hreflang="{{locale}}" lang="{{locale}}"{{#current}} aria-current="page"{{/current}}{{^current}} rel="nofollow"{{/current}}>{{name}}</a> {{/locales}}</div>',
  "pw.pager":
    '{{#pager}}<nav class="pw-pager">{{#newer}}<a href="{{newer}}" rel="prev">←</a> {{/newer}}{{#pages}}<a href="{{url}}"{{#current}} aria-current="page"{{/current}}>{{n}}</a> {{/pages}}{{#older}}<a href="{{older}}" rel="next">→</a>{{/older}}</nav>{{/pager}}',
  // The photo of the thing at hand: a section's `photo` or a post's `cover`.
  "pw.picture": `{{#photo}}${IMG}{{/photo}}{{^photo}}{{#cover}}${IMG}{{/cover}}{{/photo}}`,
  // A theme cannot load a photo from a `url` field itself. The logo's alt falls back to the site name.
  "pw.logo":
    '{{#brand.logo}}<img class="pw-logo" src="{{url}}" alt="{{alt}}{{^alt}}{{site.name}}{{/alt}}"{{#width}} width="{{width}}"{{/width}}{{#height}} height="{{height}}"{{/height}} decoding="async">{{/brand.logo}}',
  "pw.search": "{{pw.searchHtml}}",
  "pw.contactForm": "{{pw.contactFormHtml}}",
};

export const PLATFORM_TEMPLATES: Parts = Object.fromEntries(
  Object.entries(SOURCES).map(([name, src]) => [name, parseTemplate(src)]),
);

const safeAction = (path: string) => (/^\/(?!\/)/.test(path) ? path : "#");

function searchForm(c: RenderContext, action: string, query: string): Html {
  const ui = UI[c.locale];
  return html`<form class="sbox" role="search" method="get" action="${safeAction(action)}"><input type="search" name="q" value="${query}" maxlength="100" required aria-label="${ui.search}" autocomplete="off" placeholder="${ui.searchHint}"><button class="btn-s" type="submit">${ui.searchGo}</button></form>`;
}

/** The server-made markup the platform parts print, under `pw` at the top of the data. */
export function platformData(c: RenderContext, searchPath: string, query = "") {
  return {
    searchHtml: toHtml(searchForm(c, searchPath, query)),
    contactFormHtml: toHtml(contactForm(c)),
  };
}

/** The script of click-to-load players. A module runs once per page, however often it is listed. */
const UI_JS = html`<script type="module" src="/ui.js"></script>`;

/** The players of an `embed` section, in the order given; a link that no longer has a player is skipped. */
function embedPlayers(b: Extract<Block, { type: "embed" }>, c: RenderContext): Html[] {
  return b.data.items.flatMap((item) => {
    const ref = embedFromLink(item.link);
    const player = ref && embedPlayer(ref.provider, ref.embedId);
    return player ? [raw(renderPlayer(player, UI[c.locale].embed))] : [];
  });
}

function piece(b: Block, c: RenderContext): Record<string, string> | undefined {
  switch (b.type) {
    case "contact":
      return { formHtml: toHtml(hasTopics(b.data) ? topicForm(b.data, c) : contactForm(c)) };
    case "newsletter":
      return { formHtml: toHtml(newsletterForm(b.data, c)) };
    case "recommend":
      return { formHtml: toHtml(recommendForm(b.data.button, c)) };
    case "chart":
      return { chartHtml: toHtml(chartFigure(b, c)) };
    case "embed": {
      const players = embedPlayers(b, c);
      return players.length ? { embedHtml: toHtml(html`${players}${UI_JS}`) } : undefined;
    }
    default:
      return undefined;
  }
}

/** The server-made parts of a page's sections, by section id: `formHtml`, `chartHtml`, `embedHtml`. */
export const platformPieces = (blocks: readonly Block[], c: RenderContext) =>
  new Map(
    blocks.flatMap((b) => {
      const p = piece(b, c);
      return p ? [[b.id, p] as const] : [];
    }),
  );
