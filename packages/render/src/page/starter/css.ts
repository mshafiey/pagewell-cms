// The starter theme's CSS for the frame: only the brand variables, logical properties only, phone
// first; from 720px the menu sits in the header bar. Section rules: `sections-css.ts`.
// White text on `--brand-accent-fill` is safe: the brand makes that colour for white text (`contrast.ts`).
// The menu is drawn twice (bar and phone `details`); one of them is always `display:none`.

export const STARTER_FRAME_CSS = `*,*::before,*::after{box-sizing:border-box}
body{margin:0;background:var(--brand-background);color:var(--brand-ink);font-family:var(--brand-font-body);line-height:1.6;-webkit-font-smoothing:antialiased;--line:color-mix(in srgb,currentColor 14%,transparent);--soft:color-mix(in srgb,var(--brand-accent) 9%,var(--brand-background))}
img{max-inline-size:100%;block-size:auto}
a{color:inherit;text-decoration:none}
a:hover{color:var(--brand-accent-text)}
:focus-visible{outline:2px solid var(--brand-accent-fill);outline-offset:2px}
h1,h2,h3,.brand,.fname{font-family:var(--brand-font-heading);font-weight:var(--brand-heading-weight);line-height:1.2;margin:0;text-wrap:balance}
h1{font-size:2.1em;margin-block-end:.4em}
h2{font-size:1.5em;margin-block-end:.6em}
h3{font-size:1.08em}
p{margin:0 0 .8em}
.skip{position:absolute;inset-inline-start:-999px}
.skip:focus{inset-inline-start:8px;inset-block-start:8px;z-index:9;background:var(--brand-background);padding:8px 12px}
.in{max-inline-size:1040px;margin-inline:auto;padding:40px 20px}
.narrow{max-inline-size:720px}
.meta{font-size:.82em;opacity:.65}
.kick{display:inline-block;font-size:.78em;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--brand-accent-text);margin-block-end:6px}
[dir=rtl] .kick{letter-spacing:0}
.btn{display:inline-block;background:var(--brand-accent-fill);color:#fff;padding:.7em 1.2em;border-radius:var(--brand-radius);font-weight:700}
.btn:hover{color:#fff;opacity:.9}
.hdr{position:relative;border-block-end:1px solid var(--line)}
.bar{display:flex;align-items:center;gap:20px;padding-block:14px}
.brand{font-size:1.35em;margin-inline-end:auto}
.pw-logo{display:block;block-size:2.4rem;inline-size:auto;max-inline-size:14rem;object-fit:contain}
.bar>.nav{display:none}
.nav ul{display:flex;gap:22px;list-style:none;margin:0;padding:0;font-weight:500}
.nav li{position:relative}
.nav .sub{display:none;position:absolute;inset-inline-start:-12px;inset-block-start:100%;z-index:5;min-inline-size:12rem;flex-direction:column;gap:0;background:var(--brand-background);border:1px solid var(--line);border-radius:var(--brand-radius);padding:6px}
.nav .sub a{display:block;padding:6px 10px}
.nav li:hover>.sub:not(:empty),.nav li:focus-within>.sub:not(:empty){display:flex}
.pw-languages{display:flex;gap:2px;font-size:.88em;font-weight:600}
.pw-languages a{display:inline-flex;align-items:center;min-block-size:44px;padding-inline:8px}
.pw-languages a:only-child{display:none}
.pw-languages [aria-current]{text-decoration:underline;text-underline-offset:6px}
.burger summary{list-style:none;cursor:pointer;font-size:1.5em;line-height:1;padding:8px;min-inline-size:44px;text-align:center}
.burger summary::-webkit-details-marker{display:none}
.burger nav{position:absolute;inset-inline:0;z-index:5;background:var(--brand-background);border-block-end:1px solid var(--line);padding:8px 20px 16px}
.burger ul{list-style:none;margin:0;padding:0}
.burger a{display:block;padding:10px 0;border-block-end:1px solid var(--line)}
.burger .sub{padding-inline-start:16px}
@media (min-width:720px){.bar>.nav{display:block}.burger{display:none}h1{font-size:2.6em}.in{padding-inline:32px}}
.phead{padding-block-end:0}
.phead p{opacity:.8;max-inline-size:60ch}
.page:has(.s-hero)>.phead{display:none}
.post .phead{padding:0;margin-block-end:24px}
.cover{margin:0 0 24px}
.cover img{display:block;inline-size:100%;border-radius:var(--brand-radius)}
.prose{font-size:1.06em}
.prose img{border-radius:var(--brand-radius)}
.prose a{color:var(--brand-accent-text);text-decoration:underline}
.prose blockquote{margin:1.2em 0;padding-inline-start:1em;border-inline-start:3px solid var(--brand-accent-fill);font-family:var(--brand-font-heading)}
[dir=rtl] :is(em,i,blockquote){font-style:normal}
.tags{display:flex;flex-wrap:wrap;gap:8px;list-style:none;padding:0;margin:24px 0}
.tags:empty{display:none}
.tags li,.tag{font-size:.85em;padding:4px 12px;border:1px solid var(--line);border-radius:999px}
.tag.on{background:var(--brand-accent-fill);border-color:transparent;color:#fff}
.near{display:grid;gap:16px;grid-template-columns:1fr 1fr;margin-block-start:32px;border-block-start:1px solid var(--line);padding-block-start:20px}
.near:empty{display:none}
.near small{display:block;opacity:.6}
.near .older{grid-column:2;text-align:end}
.more:has(.cards:empty){display:none}
.cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:28px}
.card h3{margin-block:4px}
.card p{margin:4px 0 0}
.card .ph img{display:block;inline-size:100%;aspect-ratio:3/2;object-fit:cover;border-radius:var(--brand-radius);margin-block-end:10px}
.ph:empty{display:none}
.pw-pager{display:flex;flex-wrap:wrap;gap:6px;margin-block-start:32px}
.pw-pager a{display:inline-flex;align-items:center;justify-content:center;min-inline-size:44px;min-block-size:44px;border:1px solid var(--line);border-radius:var(--brand-radius)}
.pw-pager [aria-current]{background:var(--brand-accent-fill);color:#fff}
.hits{padding:0;list-style:none}
.hits:empty{display:none}
.hits li{padding-block:14px;border-block-end:1px solid var(--line)}
.hits a{font-weight:700;font-size:1.1em}
.hits p{margin:4px 0 0;opacity:.85}
mark{background:var(--soft);color:inherit}
.nf{text-align:center;padding-block:15vh}
.ftr{background:var(--soft);margin-block-start:48px;font-size:.93em}
.fcols{display:grid;gap:24px;grid-template-columns:repeat(auto-fit,minmax(200px,1fr))}
.fname{display:block;font-size:1.25em;margin-block-end:6px}
.contact p{margin:0 0 4px}
.contact:empty{display:none}
.flinks,.fgroup{display:flex;flex-direction:column;gap:6px}
.flinks:has(a+a){flex-flow:row wrap;gap:24px 48px}
.fgroup>a:first-child:not(:only-child){font-weight:700}
.fbottom{margin:28px 0 0;font-size:.85em;opacity:.8}
.secs{margin-block:28px}.secs:not(:has(li)){display:none}.secs h2{font-size:1em}.secs ul{list-style:none;padding:0;display:flex;flex-wrap:wrap;gap:8px 16px}`;
