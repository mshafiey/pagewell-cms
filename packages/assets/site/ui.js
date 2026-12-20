// Small clicks on live pages. Loaded with <script type="module" src="/ui.js">: it runs once per page, from
// the site itself (the page CSP allows scripts from 'self' only), never as an inline script.

function bindCopy(btn) {
  if (!navigator.clipboard || btn.dataset.bound) return;
  btn.dataset.bound = "1";
  btn.hidden = false;
  btn.addEventListener("click", async () => {
    try {
      // An empty `data-pw-copy` copies the code block next to the button.
      const text = btn.dataset.pwCopy || btn.parentElement?.querySelector("code")?.textContent || "";
      await navigator.clipboard.writeText(text);
      const label = btn.textContent;
      btn.textContent = btn.dataset.done ?? label;
      setTimeout(() => {
        btn.textContent = label;
      }, 1600);
    } catch {
      // Clipboard refused (permissions): the text stays visible to copy by hand.
    }
  });
}

// A player of another site. Until this click the page has asked nothing from the service; the frame is
// sandboxed (no access to this page, no top navigation) and the page's CSP `frame-src` lists the only hosts.
const EMBED_SANDBOX = "allow-scripts allow-same-origin allow-popups allow-presentation";
const EMBED_ALLOW = "autoplay; encrypted-media; fullscreen; picture-in-picture";

function bindEmbed(el) {
  const slot = el.querySelector(".pw-embed-slot");
  const src = el.dataset.pwEmbed ?? "";
  slot?.querySelector("button")?.addEventListener("click", () => {
    if (!src.startsWith("https://")) return;
    const frame = document.createElement("iframe");
    frame.setAttribute("sandbox", EMBED_SANDBOX);
    frame.setAttribute("allow", EMBED_ALLOW);
    // Some players need to know the page they are on; the origin only.
    frame.setAttribute("referrerpolicy", "strict-origin-when-cross-origin");
    frame.title = el.dataset.title ?? "";
    frame.src = src;
    // The service's name and link stay under the player (in an audio row they sit inside the slot).
    const about = el.querySelector(".pw-embed-about");
    slot.replaceWith(frame);
    if (about && !about.isConnected) el.append(about);
    frame.focus();
  });
}

if (typeof document !== "undefined") {
  // One broken element never stops the others.
  const each = (selector, f) =>
    document.querySelectorAll(selector).forEach((el) => {
      try {
        f(el);
      } catch {
        // Left as rendered.
      }
    });
  each("button[data-pw-copy]", bindCopy);
  each("[data-pw-embed]", bindEmbed);
}
