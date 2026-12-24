// The CSS of what the platform draws: forms, the search box, charts and players. It comes after the
// brand and before `theme.css`, so every theme has it and can change it. Brand variables and logical
// properties only. `.btn-s` text is white: the brand makes `--brand-accent-fill` dark enough for it.
// Chart colours are the accent mixed towards the page or the ink, so neighbours differ in lightness.

const ALIASES = `:root{--acc-f:var(--brand-accent-fill);--acc-t:var(--brand-accent-text);--bg:var(--brand-background);--ink:var(--brand-ink);--r:var(--brand-radius);--rb:var(--brand-radius);--line:color-mix(in srgb,var(--brand-ink) 14%,transparent)}`;

const FORMS_CSS = `.form,[data-pw-form]{display:grid;gap:10px;max-inline-size:640px}
.fld,.sbox input{font:inherit;font-size:.95em;inline-size:100%;min-inline-size:0;padding:.7em .9em;border:1px solid var(--line);border-radius:var(--brand-radius);background:var(--brand-background);color:var(--brand-ink);text-align:start}
textarea.fld{resize:vertical}.fld.tall{block-size:120px}
.pb-l{display:grid;gap:6px;font-size:.9em;font-weight:600}.pb-l .fld{font-weight:400}
.pb-who{display:grid;gap:10px;grid-template-columns:repeat(auto-fit,minmax(160px,1fr))}.pb-who[hidden]{display:none}
.pb-file input{padding:8px;border:1px dashed var(--line);border-radius:var(--brand-radius);max-inline-size:100%}
.pb-anon{display:flex;gap:8px;align-items:center}
.btn-s{justify-self:start;display:inline-block;border:0;cursor:pointer;font:inherit;font-weight:700;background:var(--brand-accent-fill);color:#fff;padding:.72em 1.25em;border-radius:var(--brand-radius)}
.hp{position:absolute;inline-size:1px;block-size:1px;overflow:hidden;clip-path:inset(50%)}
.pb-msg{margin:0;font-weight:600}
[data-pw-form="newsletter"]{display:flex;flex-wrap:wrap;gap:8px}[data-pw-form="newsletter"] .fld{flex:1 1 220px}
[data-pw-form="newsletter"] .pb-ts,[data-pw-form="newsletter"] .pb-msg{flex-basis:100%}
.ct-set{margin:0;padding:0;border:0;display:grid;gap:8px}.ct-set legend{padding:0;margin-block-end:8px;font-weight:600}
.chips{display:flex;flex-wrap:wrap;gap:8px}
.chip{display:inline-flex;align-items:center;min-block-size:40px;padding-inline:14px;border:1px solid var(--line);border-radius:999px}
.ct-chip{position:relative;cursor:pointer}.ct-chip input{position:absolute;opacity:0;inline-size:1px;block-size:1px}
.ct-chip:has(input:checked){background:var(--brand-ink);color:var(--brand-background);border-color:var(--brand-ink)}
.ct-chip:has(input:focus-visible){outline:2px solid var(--brand-accent-text);outline-offset:2px}
.ct-slots{display:grid;grid-template-columns:repeat(auto-fill,minmax(120px,1fr));gap:8px}
.sbox{display:flex;gap:8px;max-inline-size:520px;margin-block:14px 22px}.nf .sbox{margin-inline:auto}`;

const MIX = [
  "var(--acc-f)",
  "color-mix(in srgb,var(--acc-f) 45%,var(--bg))",
  "color-mix(in srgb,var(--acc-f) 55%,var(--ink))",
  "color-mix(in srgb,var(--acc-f) 22%,var(--bg))",
  "color-mix(in srgb,var(--acc-f) 20%,var(--ink))",
  "color-mix(in srgb,var(--acc-f) 70%,var(--bg))",
  "color-mix(in srgb,var(--acc-f) 80%,var(--ink))",
  "color-mix(in srgb,var(--acc-f) 10%,var(--bg))",
];

const CHART_CSS = `${MIX.map((c, i) => `.ch-${i}{--c:${c}}`).join("")}
.ch-f{margin:0;padding:16px 14px 12px;border:1px solid var(--line);border-radius:var(--r);background:var(--bg);display:flex;flex-direction:column;gap:12px}
.ch{display:block;inline-size:100%;block-size:auto;max-block-size:420px;overflow:visible}.ch-pie{max-inline-size:280px;margin-inline:auto}
.ch rect,.ch circle,.ch path{fill:var(--c)}.ch path,.ch-pie circle{stroke:var(--bg);stroke-width:1.5}
.ch-s{fill:none;stroke:var(--c);stroke-width:2.2;stroke-linejoin:round;stroke-linecap:round}.ch-a{fill:var(--c);opacity:.22}
.ch text{fill:currentColor;text-anchor:middle;font-size:10px;font-variant-numeric:tabular-nums}.ch-v{font-weight:600}.ch-l{opacity:.75}
.ch-k{display:flex;flex-wrap:wrap;gap:6px 16px;margin:0;padding:0;list-style:none;font-size:.82em}
.ch-k li{display:flex;align-items:center;gap:6px}.ch-k i{inline-size:12px;block-size:12px;border-radius:3px;background:var(--c);border:1px solid var(--line)}
.ch-src{margin-block:10px 0;font-size:.82em;opacity:.75}
.ch-t{margin-block-start:6px;font-size:.88em}.ch-t summary{min-block-size:44px;display:flex;align-items:center;font-weight:600;color:var(--acc-t);cursor:pointer}
.ch-t table{border-collapse:collapse;inline-size:100%}.ch-t caption{text-align:start;font-weight:600;padding-block-end:6px}
.ch-t th,.ch-t td{padding:6px 8px;border-block-end:1px solid var(--line);text-align:start;font-variant-numeric:tabular-nums}
`;

const EMBED_CSS = `.pw-embed{display:flex;flex-direction:column;gap:8px;margin-block:1.4em}
.pb-embed{display:flex;flex-direction:column;gap:12px}.pb-embed .pw-embed{margin:0}
.pw-embed button{display:grid;place-items:center;flex-shrink:0;border:0;border-radius:999px;cursor:pointer}
.pw-embed-about{display:flex;flex-direction:column;gap:2px;min-inline-size:0;font-size:.82em;line-height:1.45}
.pw-embed-about b{font-size:1.15em;font-weight:600}.pw-embed-about span{opacity:.75}
.pw-embed-video .pw-embed-slot{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;aspect-ratio:16/9;border-radius:var(--r);background:#1b1a17;color:#fffdf9;font-size:.88em;font-weight:600}
.pw-embed-video button{inline-size:64px;block-size:64px;background:#fffdf9;color:#1b1a17}
.pw-embed-audio .pw-embed-slot{display:flex;align-items:center;gap:12px;padding:12px;border:1px solid var(--line);border-radius:var(--r);background:var(--bg)}
.pw-embed-audio button{inline-size:48px;block-size:48px;background:var(--ink);color:var(--bg)}
.pw-embed iframe{display:block;inline-size:100%;border:0;border-radius:var(--r)}
.pw-embed-video iframe{aspect-ratio:16/9}.pw-embed-audio iframe{block-size:232px}
`;

export const PLATFORM_CSS = `${ALIASES}\n${FORMS_CSS}\n${CHART_CSS}${EMBED_CSS}`;
