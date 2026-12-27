// The starter theme's frame: the layout and one template per route type (header, menu and footer). Plain theme files, checked like any other (`checkTheme`), so an owner's AI can
// read and change them. Mustache looks a missing field up in the outer data: a card is drawn from the root
// (`{{#post.more}}`, not inside `{{#post}}`), so a card without a photo never shows the post's own.

const NAV_LINKS =
  '<ul>{{#menus.main}}<li><a href="{{url}}">{{label}}</a><ul class="sub">{{#children}}<li><a href="{{url}}">{{label}}</a></li>{{/children}}</ul></li>{{/menus.main}}</ul>';

const LAYOUT = `<a class="skip" href="#main">{{words.skip}}</a>
<header class="hdr"><div class="in bar">
{{#locales}}{{#current}}<a class="brand" href="{{url}}">{{>pw.logo}}{{^brand.logo}}{{site.name}}{{/brand.logo}}</a>{{/current}}{{/locales}}
<nav class="nav" aria-label="{{words.menu}}">{{>nav-links}}</nav>
{{>pw.languages}}
<details class="burger"><summary aria-label="{{words.menu}}">☰</summary><nav aria-label="{{words.menu}}">{{>nav-links}}</nav></details>
</div></header>
<main id="main">{{>body}}</main>
<footer class="ftr"><div class="in">
<div class="fcols">
<div><b class="fname">{{site.name}}</b>{{#site.slogan}}<p>{{site.slogan}}</p>{{/site.slogan}}</div>
<div class="contact">{{#site.address}}<p>{{site.address}}</p>{{/site.address}}{{#site.phone}}<p><a href="tel:{{site.phone}}">{{site.phone}}</a></p>{{/site.phone}}{{#site.email}}<p><a href="mailto:{{site.email}}">{{site.email}}</a></p>{{/site.email}}</div>
<nav class="flinks">{{#menus.footer}}<div class="fgroup"><a href="{{url}}">{{label}}</a>{{#children}}<a href="{{url}}">{{label}}</a>{{/children}}</div>{{/menus.footer}}</nav>
</div>
<p class="fbottom">© {{site.name}}</p>
</div></footer>`;

/** A page: its sections, each by its kind. Without a hero (it has the h1) the title is the heading. */
const PAGE = `<article class="page">{{^page.isHome}}<header class="in phead"><h1>{{page.title}}</h1></header>{{/page.isHome}}{{#page.sections}}{{>section}}{{/page.sections}}</article>`;

/** A post card: photo, title, summary, category and date. */
const CARD = `<article class="card"><a class="card-link" href="{{url}}"><div class="ph">{{>pw.pictureCard}}</div><h3>{{title}}</h3></a>{{#summary}}<p>{{summary}}</p>{{/summary}}<p class="meta">{{#category}}<a href="{{url}}">{{name}}</a> · {{/category}}<time datetime="{{publishedAt}}">{{date}}</time></p></article>`;

const POST = `{{#post}}<article class="in narrow post">
<header class="phead">{{#category}}<a class="kick" href="{{url}}">{{name}}</a>{{/category}}<h1>{{title}}</h1>
<p class="meta"><time datetime="{{publishedAt}}">{{date}}</time>{{#author}} · {{words.by}} {{author}}{{/author}}</p></header>
{{#cover}}<figure class="cover">{{>pw.picture}}</figure>{{/cover}}
<div class="prose">{{bodyHtml}}</div>
<ul class="tags">{{#tags}}<li>{{name}}</li>{{/tags}}</ul>
<nav class="near">{{#newer}}<a href="{{url}}" rel="prev"><small>{{words.newer}}</small>{{title}}</a>{{/newer}}{{#older}}<a class="older" href="{{url}}" rel="next"><small>{{words.older}}</small>{{title}}</a>{{/older}}</nav>
</article>{{/post}}
<section class="in more">{{#post.category}}<h2>{{words.moreFrom}} {{name}}</h2>{{/post.category}}<div class="cards">{{#post.more}}{{>card}}{{/post.more}}</div></section>`;

const CATEGORY = `<section class="in">
<header class="phead">{{#category}}<h1>{{name}}</h1>{{#description}}<p>{{description}}</p>{{/description}}{{/category}}</header>
<nav class="tags" aria-label="{{words.filterBy}}">{{#tags}}<a class="tag{{#active}} on{{/active}}" href="{{url}}">{{name}}</a>{{/tags}}</nav>
<div class="cards">{{#posts}}{{>card}}{{/posts}}</div>{{^posts}}<p>{{words.noPosts}}</p>{{/posts}}
{{>pw.pager}}
</section>`;

/** The site's sections (categories), so a visitor who did not find a page can go on (hidden when there are none). */
const SECTIONS = `<nav class="secs" aria-label="{{words.sections}}"><h2>{{words.sections}}</h2><ul>{{#categories}}<li><a href="{{url}}">{{name}}</a></li>{{/categories}}</ul></nav>`;

const SEARCH = `<section class="in narrow">
<header class="phead"><h1>{{words.search}}</h1></header>
{{>pw.search}}
{{#search.query}}<p class="meta">{{words.searchFor}}: {{search.query}}</p>{{/search.query}}
<ol class="hits">{{#search.hits}}<li><a href="{{url}}">{{titleHtml}}</a><p>{{snippetHtml}}</p></li>{{/search.hits}}</ol>
{{#search.query}}{{^search.hits}}<p><b>{{words.noResults}}</b></p><p>{{words.noResultsText}}</p>{{/search.hits}}{{/search.query}}
{{^search.query}}<p>{{words.searchHint}}</p>{{/search.query}}
${SECTIONS}
{{#search.more}}<p><a class="btn" href="{{url}}">{{words.older}}</a></p>{{/search.more}}
</section>`;

const NOT_FOUND = `<section class="in narrow nf">
<h1>{{words.notFoundTitle}}</h1><p>{{words.notFoundText}}</p>
{{>pw.search}}
${SECTIONS}
{{#locales}}{{#current}}<p><a class="btn" href="{{url}}">{{words.home}}</a></p>{{/current}}{{/locales}}
</section>`;

export const STARTER_FRAME = {
  "layout.html": LAYOUT,
  "nav-links.html": NAV_LINKS,
  "page.html": PAGE,
  "card.html": CARD,
  "post.html": POST,
  "category.html": CATEGORY,
  "search.html": SEARCH,
  "not-found.html": NOT_FOUND,
};
