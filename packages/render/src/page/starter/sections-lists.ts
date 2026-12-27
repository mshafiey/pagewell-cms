// The starter theme's list and post sections. A list section shows `list` (the website's list, with each
// entry's photo and link); post sections get their `posts` (or a slider its `slides`) from the
// server. The site's opening hours are `hours` at the top of the data.

const H = "{{#heading}}<h2>{{heading}}</h2>{{/heading}}";
const s = (kind: string, inner: string) =>
  `<section class="s s-${kind}"><div class="in">${inner}</div></section>`;
/** A list's name and text, unless the section hides them. */
const HEAD =
  '{{^hideTitle}}{{#list}}<h2>{{name}}</h2>{{#text}}<p class="pre">{{text}}</p>{{/text}}{{/list}}{{/hideTitle}}';
/** An entry's main words, as a link when it has one. */
const linked = (field: string) =>
  `{{#url}}<a href="{{url}}" title="{{linkLabel}}">{{/url}}{{${field}}}{{#url}}</a>{{/url}}`;
const STARS = '{{#stars}}<span class="stars s{{stars}}"></span>{{/stars}}';
/** The note and allergens beside a menu or price list. */
const ASIDE =
  '{{#asideTitle}}<aside class="item aside"><h3>{{asideTitle}}</h3><ul>{{#asideLines}}<li>{{.}}</li>{{/asideLines}}</ul></aside>{{/asideTitle}}';
const ALLERGENS = '{{#allergens}}<p class="meta pre">{{allergens}}</p>{{/allergens}}';
/** One priced line: menu items and price lists share it. */
const PRICED = (group: string) =>
  `<li><div>{{#${group}}}<span class="kick">{{${group}}}</span>{{/${group}}}<b>${linked("name")}</b>{{#text}}<p class="meta pre">{{text}}</p>{{/text}}{{#diet}}<span class="tag">{{diet}}</span>{{/diet}}{{#allergens}} <small class="meta">{{allergens}}</small>{{/allergens}}</div><span class="price">{{price}}</span></li>`;

export const STARTER_LIST_SECTIONS: Record<string, string> = {
  "section-list-prices.html": s(
    "list-prices",
    `${HEAD}<div class="with-aside"><ul class="rows prices">{{#list.entries}}${PRICED("group")}{{/list.entries}}</ul>${ASIDE}</div>${ALLERGENS}`,
  ),
  "section-list-hours.html": s(
    "list-hours",
    `<div class="split">{{#photo}}<div class="ph">{{>pw.pictureHalf}}</div>{{/photo}}<div>${HEAD}<ul class="rows">{{#list.entries}}<li><div><b>{{days}}</b>{{#note}}<p class="meta pre">{{note}}</p>{{/note}}</div><span>{{hours}}</span></li>{{/list.entries}}</ul></div></div>`,
  ),
  "section-list-people.html": s(
    "list-people",
    `${HEAD}<div class="grid">{{#list.entries}}<article class="item person">{{#photo}}<div class="ph">{{>pw.pictureCard}}</div>{{/photo}}<h3>${linked("name")}</h3>{{#role}}<p class="meta">{{role}}</p>{{/role}}{{#email}}<a href="mailto:{{email}}">{{email}}</a>{{/email}}</article>{{/list.entries}}</div>`,
  ),
  "section-list-questions.html": s(
    "list-questions",
    `${HEAD}<div class="faq">{{#list.entries}}<details><summary>{{question}}</summary><p class="pre">{{answer}}</p></details>{{/list.entries}}</div>`,
  ),
  "section-list-numbers.html": s(
    "list-numbers",
    `${HEAD}<dl class="grid stats">{{#list.entries}}<div><dt>{{label}}</dt><dd>{{value}}</dd></div>{{/list.entries}}</dl>`,
  ),
  "section-list-timeline.html": s(
    "list-timeline",
    `${HEAD}<ol class="timeline">{{#list.entries}}<li><span class="kick">{{when}}</span><h3>${linked("title")}</h3>{{#body}}<p class="pre">{{body}}</p>{{/body}}</li>{{/list.entries}}</ol>`,
  ),
  "section-list-steps.html": s(
    "list-steps",
    `${HEAD}<ol class="grid numbered">{{#list.entries}}<li class="item"><h3>${linked("title")}</h3>{{#body}}<p class="pre">{{body}}</p>{{/body}}</li>{{/list.entries}}</ol>`,
  ),
  "section-list-reviews.html": s(
    "list-reviews",
    `${HEAD}<div class="grid">{{#list.entries}}<figure class="item quote">${STARS}<blockquote class="pre">{{quote}}</blockquote><figcaption><b>{{author}}</b>{{#role}} · {{role}}{{/role}}</figcaption></figure>{{/list.entries}}</div>`,
  ),
  "section-latest-posts.html": s(
    "latest-posts",
    `${H}<div class="cards">{{#posts}}{{>card}}{{/posts}}</div>`,
  ),
  "section-slider.html": s(
    "slider",
    `${H}<div class="slides">{{#slides}}<figure class="slide"><div class="ph">{{>pw.pictureCard}}</div><figcaption>{{#title}}<b>{{#href}}<a href="{{href}}">{{/href}}{{title}}{{#href}}</a>{{/href}}</b>{{/title}}{{#caption}}<p>{{caption}}</p>{{/caption}}</figcaption></figure>{{/slides}}</div>`,
  ),
};
