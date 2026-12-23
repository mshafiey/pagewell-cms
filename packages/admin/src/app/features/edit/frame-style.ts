import type { Reach } from "./parts.logic";

/** The page has its own colours, so these are not admin tokens. Readable on light and dark pages. */
export const PART_COLOURS: Record<Reach, string> = { site: "#c2570c", page: "#2563eb", content: "#0f766e" };
/** Added to the page in the frame: what can be clicked, what is chosen, what visitors do not see. */
export const FRAME_STYLE = `
.site{min-height:0!important}
.pw-add{display:none!important}
.pw-edit :is(.pw-b.pw-sel+.pw-add,.pw-b:has(.pw-sel)+.pw-add,.pw-add:has(+.pw-b.pw-sel),.pw-add:has(+.pw-b .pw-sel),.pw-add:only-child,.pw-add:only-of-type,.pw-add:not(:has(~.pw-add))){display:block!important}
.pw-edit .pw-add{direction:ltr;position:relative;z-index:5;block-size:28px;margin:-14px auto;padding:0 14px;border:1.5px dashed #2563eb;border-radius:999px;background:#fff;color:#1d4ed8;font:600 13px/1.4 system-ui,sans-serif;cursor:pointer;opacity:.55}
.pw-edit .pw-add.pw-first{inline-size:min(100% - 32px,560px);block-size:120px;margin:32px auto;border-radius:18px;font-size:17px;opacity:1}
.pw-edit .pw-add:is(:hover,:focus-visible){opacity:1}
.pw-look :is(.pw-hid,.pw-note,.pw-none,.pw-noph){display:none!important}
.pw-edit [data-r]{cursor:pointer}
.pw-edit [data-r]:is(.pw-hov,:focus-visible){outline:2px dashed var(--pw-part,#2563eb);outline-offset:3px}
.pw-edit [data-r].pw-sel{outline:3px solid var(--pw-part);outline-offset:3px}
.pw-edit :is(section,.pw-b)[data-r]:is(.pw-hov,.pw-sel,:focus-visible){outline-offset:-3px}
.pw-edit .pw-hid{opacity:.45}
.pw-edit .pw-none{display:block;margin:12px;padding:18px;border:2px dashed currentColor;border-radius:12px;opacity:.6;text-align:center}
.pw-edit .pw-none::before{content:attr(data-none)}
.pw-edit .pw-noph{display:grid;place-items:center;min-block-size:160px;margin:0;border:2px dashed currentColor;border-radius:var(--r,12px);opacity:.55;font:600 15px/1.4 system-ui,sans-serif;direction:ltr}`;
