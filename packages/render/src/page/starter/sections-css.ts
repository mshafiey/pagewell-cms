// The starter theme's CSS for the text and photo sections: brand variables and logical properties only.
// White text on `--brand-accent-fill` is safe (the brand makes that colour for white text).

export const STARTER_SECTIONS_CSS = `.s .in{padding-block:44px}
.s h2{font-size:1.7em}
.pre{white-space:pre-line}
.lede{font-size:1.15em;opacity:.88;max-inline-size:52ch}
.more{display:inline-block;margin-block-start:8px;font-weight:600;color:var(--brand-accent-text)}
.row{display:flex;flex-wrap:wrap;align-items:center;gap:16px}
.ph img{display:block;inline-size:100%;block-size:100%;object-fit:cover;border-radius:var(--brand-radius)}
.grid{display:grid;gap:24px;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));list-style:none;padding:0;margin:0}
.grid.two{grid-template-columns:repeat(auto-fit,minmax(280px,1fr))}
.item{background:color-mix(in srgb,currentColor 4%,transparent);border:1px solid var(--line);border-radius:var(--brand-radius);padding:20px}
.item .ph{aspect-ratio:3/2;margin:-20px -20px 14px;overflow:hidden;border-end-start-radius:0;border-end-end-radius:0}
.item .ph img{border-end-start-radius:0;border-end-end-radius:0}
.item h3{margin-block-end:6px}
.item p{margin-block-end:6px}
.split{display:grid;gap:32px;align-items:center}
@media (min-width:720px){.split{grid-template-columns:1fr 1fr}.side-start .split>.ph{order:-1}.side-end .split>.ph{order:2}}
.split>.ph img{block-size:auto}
.s-hero .in{padding-block:64px}
.s-hero h1{font-size:2.4em;max-inline-size:18ch}
.s-hero .btn{margin-block-start:8px}
.s-hero.with-photo .in{display:grid;gap:32px;align-items:center}
@media (min-width:720px){.s-hero h1{font-size:3.2em}.s-hero.with-photo .in{grid-template-columns:1.1fr 1fr}}
.s-hero .ph{aspect-ratio:4/3}
.s-proposal h1{font-size:2.4em}
.card-box ul{margin-block:12px}
.s-cta{background:var(--brand-accent-fill);color:#fff;text-align:center}
.s-cta .btn{background:#fff;color:var(--brand-accent-fill)}
.s-cta p{max-inline-size:52ch;margin-inline:auto}
.s-band{background:var(--soft)}
.s-side-text .split{align-items:start}
.quote blockquote,.s-photo-quote blockquote{margin:0 0 12px;font-family:var(--brand-font-heading);font-size:1.15em}
.s-photo-quote blockquote{font-size:1.6em;line-height:1.35}
.stars{display:block;color:var(--brand-accent-text);letter-spacing:2px;margin-block-end:6px}
.stars.s1::before{content:"★"}.stars.s2::before{content:"★★"}.stars.s3::before{content:"★★★"}.stars.s4::before{content:"★★★★"}.stars.s5::before{content:"★★★★★"}
.faq details{border-block-end:1px solid var(--line);padding-block:14px}
.faq summary{cursor:pointer;font-weight:600;font-size:1.05em}
.faq details p{margin-block:10px 0}
.numbered{counter-reset:n}
.numbered>li{counter-increment:n}
.numbered>li::before{content:counter(n,var(--brand-digits));display:inline-flex;align-items:center;justify-content:center;inline-size:2em;block-size:2em;border-radius:50%;background:var(--brand-accent-fill);color:#fff;font-weight:700;margin-block-end:10px}
.timeline{list-style:none;padding:0;margin:0;border-inline-start:2px solid var(--line)}
.timeline li{position:relative;padding-inline-start:24px;padding-block-end:24px}
.timeline li::before{content:"";position:absolute;inset-inline-start:-7px;inset-block-start:6px;inline-size:12px;block-size:12px;border-radius:50%;background:var(--brand-accent-fill)}
.mosaic{display:grid;gap:12px;grid-template-columns:repeat(auto-fit,minmax(160px,1fr))}
.mosaic .ph{aspect-ratio:1}
.stats{text-align:center}
.stats div{display:flex;flex-direction:column-reverse;justify-content:flex-end}
.stats dd{margin:0;font-family:var(--brand-font-heading);font-size:2.4em;font-weight:var(--brand-heading-weight);color:var(--brand-accent-text)}
.rows{list-style:none;padding:0;margin:0}
.rows>li{display:flex;justify-content:space-between;align-items:center;gap:16px;padding-block:14px;border-block-end:1px solid var(--line)}
.rows h3{margin:0}
.rows .meta{margin:0}
.logos{display:flex;flex-wrap:wrap;justify-content:center;gap:12px 36px;list-style:none;padding:0;font-family:var(--brand-font-heading);font-size:1.2em;opacity:.7}
.s-logos .meta{text-align:center}
.url{font-family:ui-monospace,monospace;font-size:.92em;word-break:break-all;color:var(--brand-accent-text)}
.yes h3::before{content:"✓ ";color:var(--brand-accent-text)}
.no h3::before{content:"✕ "}
.st-ready .w-soon,.st-soon .w-ready{display:none}
.plan.best{border:2px solid var(--brand-accent-fill)}
.price b{font-size:1.8em;font-family:var(--brand-font-heading)}
.plan ul{padding-inline-start:1.2em;margin-block:12px}
.s-plans .in>.meta{margin-block-start:14px}
.scroll{overflow-x:auto}
.compare{border-collapse:collapse;inline-size:100%;min-inline-size:480px}
.compare th,.compare td{padding:10px;border-block-end:1px solid var(--line);text-align:start}
.pct{font-weight:700;color:var(--brand-accent-text)}
.s .meta span{margin-inline-end:10px}
.with-aside{display:grid;gap:28px}
@media (min-width:720px){.with-aside:has(.aside){grid-template-columns:2fr 1fr;align-items:start}}
.prices .price{font-weight:700;white-space:nowrap}
.prices .tag{display:inline-block;margin-block-start:4px}
.prices .kick{display:block;margin-block-end:2px}
.week li.closed{opacity:.6}
.slides{display:grid;grid-auto-flow:column;grid-auto-columns:min(85%,420px);gap:16px;overflow-x:auto;scroll-snap-type:x mandatory;padding-block-end:8px}
.slide{margin:0;scroll-snap-align:start}
.slide .ph{aspect-ratio:3/2;margin-block-end:8px}
.slide p{margin:4px 0 0;opacity:.8}
.split.top{align-items:start}
.contact-lines{margin:0;display:grid;gap:12px}
.contact-lines:empty{display:none}
.split:has(>.contact-lines:empty){grid-template-columns:minmax(0,640px)}
.contact-lines dt{font-size:.8em;opacity:.65}
.contact-lines dd{margin:0;font-weight:600}
.s-newsletter{background:var(--soft)}
.players{display:grid;gap:16px}`;
