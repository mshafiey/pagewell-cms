// The theme preview inside the chat, as an MCP Apps view. One fixed page of ours (no theme code runs in it):
// it gets the drawn page from `preview_theme`'s `_meta.view` and shows it in an inner frame with no rights
// at all (`sandbox=""`: no script, no form, no own origin), phone or computer wide.

export const PREVIEW_VIEW_URI = "ui://pagewell/preview";
const PREVIEW_VIEW_MIME = "text/html;profile=mcp-app";

// The MCP Apps bridge (JSON-RPC over postMessage with the host): initialize, then the tool result arrives.
// Only messages from the host frame count; the link opens through the host (`ui/open-link`), and only a
// preview link of this admin.
const SCRIPT = `
const page = document.getElementById("page");
let link = "";
const send = (m) => parent.postMessage({ jsonrpc: "2.0", ...m }, "*");
send({ id: 1, method: "ui/initialize", params: { appInfo: { name: "pagewell-preview", version: "1" }, appCapabilities: {}, protocolVersion: "2026-01-26" } });
addEventListener("message", (e) => {
  const m = e.data;
  if (e.source !== parent || !m || m.jsonrpc !== "2.0") return;
  if (m.id === 1 && m.result) send({ method: "ui/notifications/initialized", params: {} });
  if (m.method !== "ui/notifications/tool-result") return;
  const s = m.params && m.params._meta && m.params._meta.view;
  page.srcdoc = s && typeof s.html === "string" ? s.html : "<p>This page is too big to show here: open the link.</p>";
  if (s && typeof s.previewUrl === "string" && s.previewUrl.startsWith(PREVIEW_BASE)) link = s.previewUrl;
});
for (const b of document.querySelectorAll("[data-w]")) b.onclick = () => { page.style.inlineSize = b.dataset.w; };
document.getElementById("open").onclick = () => link && send({ id: 2, method: "ui/open-link", params: { url: link } });
`;

const STYLE =
  "body{margin:0;font:14px system-ui,sans-serif;background:#f4f4f5}.bar{display:flex;gap:.5rem;padding:.5rem}button{font:inherit;padding:.3rem .8rem;border:1px solid #d4d4d8;border-radius:.5rem;background:#fff;cursor:pointer}#page{display:block;margin-inline:auto;inline-size:100%;block-size:640px;border:0;background:#fff}";

/** The base every preview link starts with. */
export const previewBase = (adminOrigin: string) => `${adminOrigin}/preview/theme/`;

const viewHtml = (adminOrigin: string) =>
  `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<style>${STYLE}</style>
</head><body><div class="bar"><button data-w="390px">Phone</button><button data-w="100%">Computer</button><button id="open">Open the link</button></div>
<iframe id="page" sandbox="" title="Preview of the website"></iframe>
<script>const PREVIEW_BASE = ${JSON.stringify(previewBase(adminOrigin)).replace(/</g, "\\u003c")};${SCRIPT}</script></body></html>`;

/**
 * The view as `resources/list` and `resources/read` show it. It loads nothing from outside (`csp` empty):
 * the chat shows layout and words, the link shows the whole page with its photos and fonts.
 */
export function previewView(adminOrigin: string) {
  const meta = { ui: { csp: { resourceDomains: [] }, prefersBorder: true } };
  return {
    listed: { uri: PREVIEW_VIEW_URI, name: "Theme preview", mimeType: PREVIEW_VIEW_MIME, _meta: meta },
    content: { uri: PREVIEW_VIEW_URI, mimeType: PREVIEW_VIEW_MIME, text: viewHtml(adminOrigin), _meta: meta },
  };
}

/** Longest drawn page the view gets; a longer one is left out and the view says to open the link. */
export const PREVIEW_HTML_MAX = 400_000;
const VIEW_CSP = `<meta http-equiv="content-security-policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'">`;

/** The drawn page for the view, with its own CSP in case a host skips the view's: inline styles and `data:` images only. */
export function forView(html: string): string | undefined {
  const page = html.replace("<head>", `<head>${VIEW_CSP}`);
  return page.length <= PREVIEW_HTML_MAX ? page : undefined;
}
