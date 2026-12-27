// The starter theme's company and personal sections. A one-per-line field comes as `<field>Lines`, the
// compare table's cells as `<field>Cells` (site data). No script: switches (monthly or yearly, km
// or miles, shelves) show every value instead.

const H = "{{#heading}}<h2>{{heading}}</h2>{{/heading}}";
const s = (kind: string, inner: string) =>
  `<section class="s s-${kind}"><div class="in">${inner}</div></section>`;
const LINK = '{{#link}}<a class="more" href="{{href}}">{{label}}</a>{{/link}}';
const STARS = '{{#stars}}<span class="stars s{{stars}}"></span>{{/stars}}';
/** Distance, climb and time of a walk. */
const WALK_FACTS =
  '<p class="meta">{{#km}}<span>{{words.distance}} {{km}} {{words.km}}</span> {{/km}}{{#climb}}<span>{{words.climb}} {{climb}} {{words.m}}</span> {{/climb}}{{#time}}<span>{{words.time}} {{time}}</span>{{/time}}</p>';

export const STARTER_MORE_SECTIONS: Record<string, string> = {
  "section-proposal.html": `<section class="s s-proposal"><div class="in split"><div>{{#kicker}}<span class="kick">{{kicker}}</span>{{/kicker}}<h1>{{heading}}</h1>{{#lede}}<p class="lede pre">{{lede}}</p>{{/lede}}<p class="row">{{#cta}}<a class="btn" href="{{href}}">{{label}}</a>{{/cta}}{{#cta2}}<a class="more" href="{{href}}">{{label}}</a>{{/cta2}}</p>{{#note}}<p class="meta">{{note}}</p>{{/note}}</div><div class="item card-box"><b>{{agent}}</b>{{#intro}}<p>{{intro}}</p>{{/intro}}<ul class="rows">{{#items}}<li><span>{{title}}</span>{{#meta}}<small class="meta">{{meta}}</small>{{/meta}}</li>{{/items}}</ul><p class="row"><span class="btn">{{approve}}</span><span class="tag">{{reject}}</span></p>{{#log}}<p class="meta">{{log}}</p>{{/log}}</div></div></section>`,
  "section-logos.html": s(
    "logos",
    '{{#label}}<p class="meta">{{label}}</p>{{/label}}<ul class="logos">{{#items}}<li>{{name}}</li>{{/items}}</ul>',
  ),
  "section-connect.html": s(
    "connect",
    `<div class="split"><div><h2>{{heading}}</h2>{{#body}}<p class="pre">{{body}}</p>{{/body}}<ul class="tags">{{#tagsLines}}<li>{{.}}</li>{{/tagsLines}}</ul></div><div class="item">{{#step1}}<p>{{step1}}</p>{{/step1}}<p><a class="url" href="{{url}}">{{url}}</a></p>{{#step2}}<p>{{step2}}</p>{{/step2}}{{#toolsTitle}}<h3>{{toolsTitle}}</h3>{{/toolsTitle}}<ul class="rows">{{#items}}<li><b>{{name}}</b>{{#text}} <span class="meta">{{text}}</span>{{/text}}</li>{{/items}}</ul></div></div>`,
  ),
  "section-rules.html": s(
    "rules",
    `${H}<div class="grid two"><div class="item yes"><h3>{{canTitle}}</h3><ul>{{#canLines}}<li>{{.}}</li>{{/canLines}}</ul></div><div class="item no"><h3>{{neverTitle}}</h3><ul>{{#neverLines}}<li>{{.}}</li>{{/neverLines}}</ul></div></div>`,
  ),
  "section-roles.html": s(
    "roles",
    `${H}{{#intro}}<p class="pre">{{intro}}</p>{{/intro}}<div class="grid">{{#items}}<div class="item"><h3>{{name}}</h3><ul>{{#toolsLines}}<li>{{.}}</li>{{/toolsLines}}</ul></div>{{/items}}</div>`,
  ),
  "section-apps.html": s(
    "apps",
    `${H}<div class="grid">{{#items}}<article class="item"><h3>{{title}}</h3>{{#body}}<p class="pre">{{body}}</p>{{/body}}{{#meta}}<p class="meta">{{meta}}</p>{{/meta}}{{#status}}<span class="tag st-{{status}}"><span class="w-ready">{{words.ready}}</span><span class="w-soon">{{words.soon}}</span></span>{{/status}}</article>{{/items}}</div>`,
  ),
  "section-band.html": s(
    "band",
    `${H}<div class="grid">{{#items}}<div><h3>{{title}}</h3>{{#body}}<p class="pre">{{body}}</p>{{/body}}</div>{{/items}}</div>`,
  ),
  "section-plans.html": s(
    "plans",
    `${H}{{#yearly}}<p class="meta">{{monthly}} · {{yearly}}</p>{{/yearly}}<div class="grid plans">{{#items}}<article class="item plan{{#best}} best{{/best}}"><h3>{{name}}</h3>{{#for}}<p class="meta">{{for}}</p>{{/for}}<p class="price"><b>{{price}}</b>{{#per}} <span class="meta">{{per}}</span>{{/per}}</p>{{#yearPrice}}<p class="meta">{{yearPrice}}</p>{{/yearPrice}}{{#note}}<p class="meta">{{note}}</p>{{/note}}<ul>{{#featuresLines}}<li>{{.}}</li>{{/featuresLines}}</ul>{{#link}}<a class="btn" href="{{href}}">{{label}}</a>{{/link}}</article>{{/items}}</div>{{#note}}<p class="meta">{{note}}</p>{{/note}}`,
  ),
  "section-compare.html": s(
    "compare",
    `${H}<div class="scroll"><table class="compare"><thead><tr><td></td>{{#columnsCells}}<th scope="col">{{.}}</th>{{/columnsCells}}</tr></thead><tbody>{{#items}}<tr><th scope="row">{{label}}</th>{{#valuesCells}}<td>{{.}}</td>{{/valuesCells}}</tr>{{/items}}</tbody></table></div>`,
  ),
  "section-costs.html": s(
    "costs",
    `${H}{{#body}}<p class="pre">{{body}}</p>{{/body}}<ul class="rows">{{#items}}<li><div><b>{{what}}</b>{{#who}} <span class="meta">{{who}}</span>{{/who}}</div><span class="price">{{price}}</span></li>{{/items}}</ul>`,
  ),
  "section-now.html": s(
    "now",
    `${H}<div class="grid">{{#items}}<article class="item"><span class="kick">{{label}}</span><h3>{{title}}</h3>{{#meta}}<p class="meta">{{meta}}</p>{{/meta}}{{#progress}}<p class="meta pct">{{progress}}%</p>{{/progress}}${LINK}</article>{{/items}}</div>`,
  ),
  "section-walk.html": s(
    "walk",
    `<div class="split">{{#photo}}<div class="ph">{{>pw.pictureHalf}}</div>{{/photo}}<div>{{#kicker}}<span class="kick">{{kicker}}</span>{{/kicker}}<h2>{{heading}}</h2>${WALK_FACTS}{{#body}}<p class="pre">{{body}}</p>{{/body}}${LINK}</div></div>`,
  ),
  "section-walks.html": s(
    "walks",
    `${H}<div class="grid">{{#items}}<article class="item">{{#photo}}<div class="ph">{{>pw.pictureCard}}</div>{{/photo}}{{#region}}<span class="kick">{{region}}</span>{{/region}}<h3>{{name}}</h3>{{#level}}<span class="tag">{{level}}</span>{{/level}}${WALK_FACTS}{{#text}}<p class="pre">{{text}}</p>{{/text}}${LINK}</article>{{/items}}</div>`,
  ),
  "section-books.html": s(
    "books",
    `${H}{{#goalLabel}}<p class="meta">{{goalLabel}} {{goalDone}} / {{goalTotal}}{{#goalNote}} · {{goalNote}}{{/goalNote}}</p>{{/goalLabel}}<div class="grid">{{#items}}<article class="item"><span class="kick">{{shelf}}</span><h3>{{title}}</h3><p class="meta">{{author}}{{#year}} · {{year}}{{/year}}{{#lang}} · {{lang}}{{/lang}}</p>${STARS}{{#line}}<blockquote>{{line}}</blockquote>{{/line}}{{#note}}<p class="pre">{{note}}</p>{{/note}}</article>{{/items}}</div>`,
  ),
  "section-packing.html": s(
    "packing",
    `${H}{{#body}}<p class="pre">{{body}}</p>{{/body}}<ul class="rows">{{#items}}<li><span>{{name}}</span>{{#weight}}<span class="meta">{{weight}}</span>{{/weight}}</li>{{/items}}</ul>`,
  ),
  "section-notes-list.html": s(
    "notes-list",
    `${H}<ul class="rows notes">{{#items}}<li><div><time class="meta" datetime="{{date}}">{{date}}</time><h3>{{#link}}<a href="{{href}}">{{/link}}{{title}}{{#link}}</a>{{/link}}</h3>{{#text}}<p class="pre">{{text}}</p>{{/text}}<ul class="tags">{{#tagsLines}}<li>{{.}}</li>{{/tagsLines}}</ul></div></li>{{/items}}</ul>`,
  ),
};
