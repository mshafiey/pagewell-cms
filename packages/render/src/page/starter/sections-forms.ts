// The starter theme's forms, chart and players. The server draws what needs it as `formHtml`,
// `chartHtml` and `embedHtml` (styled by the platform's CSS); the theme places the words around them.

const H = "{{#heading}}<h2>{{heading}}</h2>{{/heading}}";
const INTRO = '{{#intro}}<p class="lede pre">{{intro}}</p>{{/intro}}';
const s = (kind: string, inner: string, id = "") =>
  `<section class="s s-${kind}"${id && ` id="${id}"`}><div class="in">${inner}</div></section>`;
/** One line of the contact details, left out when empty. */
const line = (field: string, word: string, link = "") =>
  `{{#${field}}}<div><dt>{{words.${word}}}</dt><dd>${link ? `<a href="${link}{{${field}}}">{{${field}}}</a>` : `{{${field}}}`}</dd></div>{{/${field}}}`;

export const STARTER_FORM_SECTIONS: Record<string, string> = {
  "section-contact.html": s(
    "contact",
    `${H}${INTRO}<div class="split top"><dl class="contact-lines">${line("address", "address")}${line("phone", "phone", "tel:")}${line("email", "mail", "mailto:")}${line("hours", "hours")}</dl>{{formHtml}}</div>`,
  ),
  "section-newsletter.html": s(
    "newsletter",
    `<div class="split"><div><h2>{{heading}}</h2>{{#body}}<p class="pre">{{body}}</p>{{/body}}</div>{{formHtml}}</div>`,
  ),
  "section-recommend.html": s(
    "recommend",
    `<div class="split">{{#photo}}<div class="ph">{{>pw.pictureHalf}}</div>{{/photo}}<div>{{#kicker}}<span class="kick">{{kicker}}</span>{{/kicker}}${H}${INTRO}{{formHtml}}</div></div>`,
  ),
  "section-chart.html": s("chart", `${H}${INTRO}{{chartHtml}}`),
  "section-embed.html": s("embed", `${H}<div class="players">{{embedHtml}}</div>`),
};
