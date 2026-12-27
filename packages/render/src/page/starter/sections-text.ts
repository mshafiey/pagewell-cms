// The starter theme's text and photo sections , one part per kind (`{{>section}}` picks it). Every section
// is `<section class="s s-<kind>">`; the page hides its own title when a hero has the h1 (`frame.ts`).
// An item that lacks a field gets it empty (`withOwnFields`), so it never shows its section's.

const H = "{{#heading}}<h2>{{heading}}</h2>{{/heading}}";
const s = (kind: string, inner: string, extra = "") =>
  `<section class="s s-${kind}${extra}"><div class="in">${inner}</div></section>`;
const LINK = '{{#link}}<a class="more" href="{{href}}">{{label}}</a>{{/link}}';

/** A card of `cards` and `services`: photo, title, words and a link. */
const CARD = `<article class="item">{{#photo}}<div class="ph">{{>pw.pictureCard}}</div>{{/photo}}<h3>{{title}}</h3>{{#body}}<p class="pre">{{body}}</p>{{/body}}${LINK}</article>`;

export const STARTER_TEXT_SECTIONS: Record<string, string> = {
  "section-hero.html": `<section class="s s-hero{{#photo}} with-photo{{/photo}}"><div class="in"><div class="hero-words"><h1>{{heading}}</h1>{{#subheading}}<p class="lede pre">{{subheading}}</p>{{/subheading}}{{#cta}}<a class="btn" href="{{href}}">{{label}}</a>{{/cta}}</div>{{#photo}}<div class="ph">{{>pw.pictureHalf}}</div>{{/photo}}</div></section>`,
  "section-text-image.html": s(
    "text-image",
    `<div class="split">{{#photo}}<div class="ph">{{>pw.pictureHalf}}</div>{{/photo}}<div>${H}<div class="prose">{{bodyHtml}}</div></div></div>`,
    " side-{{imageSide}}",
  ),
  "section-side-text.html": s(
    "side-text",
    `<div class="split"><h2>{{heading}}</h2><div class="prose">{{bodyHtml}}</div></div>`,
  ),
  "section-cards.html": s("cards", `${H}<div class="grid">{{#cards}}${CARD}{{/cards}}</div>`),
  "section-services.html": s("services", `${H}<div class="grid">{{#items}}${CARD}{{/items}}</div>`),
  "section-team.html": s(
    "team",
    `${H}<div class="grid">{{#members}}<article class="item person">{{#photo}}<div class="ph">{{>pw.pictureCard}}</div>{{/photo}}<h3>{{name}}</h3>{{#role}}<p class="meta">{{role}}</p>{{/role}}{{#email}}<a href="mailto:{{email}}">{{email}}</a>{{/email}}</article>{{/members}}</div>`,
  ),
  "section-testimonials.html": s(
    "testimonials",
    `${H}<div class="grid">{{#items}}<figure class="item quote">{{#stars}}<span class="stars s{{stars}}"></span>{{/stars}}<blockquote>{{quote}}</blockquote><figcaption><b>{{author}}</b>{{#role}} · {{role}}{{/role}}</figcaption></figure>{{/items}}</div>`,
  ),
  "section-faq.html": s(
    "faq",
    `${H}<div class="faq">{{#items}}<details><summary>{{question}}</summary><p class="pre">{{answer}}</p></details>{{/items}}</div>`,
  ),
  "section-cta.html": s(
    "cta",
    `<h2>{{heading}}</h2>{{#body}}<p class="pre">{{body}}</p>{{/body}}{{#link}}<a class="btn" href="{{href}}">{{label}}</a>{{/link}}`,
  ),
  "section-steps.html": s(
    "steps",
    `${H}<ol class="grid numbered">{{#items}}<li class="item"><h3>{{title}}</h3>{{#body}}<p class="pre">{{body}}</p>{{/body}}</li>{{/items}}</ol>`,
  ),
  "section-timeline.html": s(
    "timeline",
    `${H}<ol class="timeline">{{#items}}<li><span class="kick">{{when}}</span><h3>{{#link}}<a href="{{href}}" title="{{label}}">{{/link}}{{title}}{{#link}}</a>{{/link}}</h3>{{#body}}<p class="pre">{{body}}</p>{{/body}}</li>{{/items}}</ol>`,
  ),
  "section-photo-quote.html": s(
    "photo-quote",
    `<figure class="split">{{#photo}}<div class="ph">{{>pw.pictureHalf}}</div>{{/photo}}<div><blockquote>{{quote}}</blockquote>{{#author}}<figcaption><b>{{author}}</b>{{#role}} · {{role}}{{/role}}</figcaption>{{/author}}</div></figure>`,
  ),
  "section-mosaic.html": s(
    "mosaic",
    `${H}<div class="mosaic">{{#photos}}<div class="ph">{{>pw.pictureCard}}</div>{{/photos}}</div>`,
  ),
  "section-stats.html": s(
    "stats",
    `${H}<dl class="grid stats">{{#items}}<div><dt>{{label}}</dt><dd>{{value}}</dd></div>{{/items}}</dl>`,
  ),
  "section-jobs.html": s(
    "jobs",
    `${H}{{#intro}}<p class="pre">{{intro}}</p>{{/intro}}<ul class="rows">{{#items}}<li><div><h3>{{title}}</h3>{{#meta}}<p class="meta">{{meta}}</p>{{/meta}}</div>${LINK}</li>{{/items}}</ul>`,
  ),
};
