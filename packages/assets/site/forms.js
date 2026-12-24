// The visitor forms of live pages: contact, newsletter sign-up, requests (sent as one contact
// message) and plugin forms (their `fields`, to the form's own address). Adds the bot check (Cloudflare Turnstile) and posts JSON to the public API. No framework, no
// inline script (CSP). The page loads it once per form, so each form is bound only once.
(() => {
  const TURNSTILE = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
  const forms = document.querySelectorAll(
    'form:is([data-pw-form="request"],[data-pw-form="contact"],[data-pw-form="newsletter"],[data-pw-form="plugin"]):not([data-bound])',
  );
  if (!forms.length) return;
  let ready = null;
  function loadTurnstile() {
    ready ??= new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = TURNSTILE;
      s.async = true;
      s.onload = () => resolve(window.turnstile);
      s.onerror = reject;
      document.head.appendChild(s);
    });
    return ready;
  }

  /** The bot check in the form's box; returns a getter for the current token and a reset. */
  function challenge(form, key) {
    const box = form.querySelector(".pb-ts");
    let token = "";
    loadTurnstile().then((t) => {
      t.render(box, {
        sitekey: key,
        callback: (v) => {
          token = v;
        },
        "expired-callback": () => {
          token = "";
        },
      });
    });
    return {
      token: () => token,
      reset: () => {
        token = "";
        if (window.turnstile) window.turnstile.reset(box);
      },
    };
  }

  /** A site on the developer's own computer has no bot check. Any other site refuses this stand-in token. */
  const NO_CHECK = { token: () => "none", reset() {} };

  /**
   * A site with no bot check key cannot send. The form stays, so a visitor is told why, and never
   * falls back to the browser's own sending (which would put the name and message in the address).
   */
  function notSetUp(form, say) {
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      say(form.getAttribute("data-off"), true);
    });
  }

  /** The plain message box as typed; else "Subject" then one "Label: value" line per field marked data-label. */
  function message(form) {
    const plain = form.querySelector('textarea[name="message"]:not([data-label])');
    if (plain) return plain.value.trim().slice(0, 2000);
    const lines = [form.getAttribute("data-subject") || ""];
    form.querySelectorAll("[data-label]").forEach((el) => {
      if (el.type === "radio" && !el.checked) return; // chips: only the chosen one
      if (el.value.trim()) lines.push(`${el.getAttribute("data-label")}: ${el.value.trim()}`);
    });
    return lines.join("\n").slice(0, 2000);
  }

  /** A plugin form's `fields`, keyed by data-field (not the input's name); an empty one is left out, a tick is `true`. */
  function fieldsOf(form) {
    const fields = {};
    form.querySelectorAll("[data-field]").forEach((el) => {
      if (el.closest?.("[hidden]")) return; // "Send without my name"
      const key = el.getAttribute("data-field");
      if (el.type === "checkbox") {
        if (el.checked) fields[key] = true;
      } else if (el.value.trim()) fields[key] = el.value.trim();
    });
    return fields;
  }

  /** The hidden trap field, found in its own box: a form field of the same name never stands in for it. */
  const trap = (form) => form.querySelector('.hp input[name="website"]')?.value ?? "";

  function bodyOf(form, token) {
    const get = (name) => form.querySelector(`[name="${name}"]`)?.value ?? "";
    if (form.getAttribute("data-pw-form") === "plugin") {
      return { fields: fieldsOf(form), captchaToken: token, website: trap(form) };
    }
    const body = { email: get("email"), locale: get("locale"), captchaToken: token, website: trap(form) };
    if (form.getAttribute("data-pw-form") === "newsletter") return body;
    return { ...body, name: get("name"), message: message(form) };
  }

  /** "Send without my name" hides the inputs about the person; a sent form shows them again. */
  function anonymous(form) {
    const tick = form.querySelector(".pb-anon input");
    const show = () => {
      if (tick) form.querySelector(".pb-who").hidden = tick.checked;
    };
    if (tick) tick.addEventListener("change", show);
    return show;
  }

  /** The visitor's photos; null when they are too many or too large. */
  function photosOf(form) {
    const input = form.querySelector('input[name="photo"]');
    const files = [...(input?.files ?? [])];
    const most = Number(input?.dataset.maxBytes) || Number.POSITIVE_INFINITY;
    return files.length > Number(input?.dataset.max ?? 0) || files.some((f) => f.size > most) ? null : files;
  }

  /** JSON; with photos a multipart body whose `payload` is that JSON. The browser then sets the content type. */
  function requestOf(json, photos) {
    if (!photos.length) return { headers: { "content-type": "application/json" }, body: json };
    const body = new FormData();
    body.set("payload", json);
    for (const photo of photos) body.append("photo", photo);
    return { body };
  }

  /** A plugin form posts to its own address, made by the server; anything but a plugin form path: none. */
  function addressOf(form) {
    const kind = form.getAttribute("data-pw-form");
    if (kind === "newsletter") return "/api/public/newsletter";
    if (kind !== "plugin") return "/api/public/contact";
    const action = form.getAttribute("action") || "";
    return action.startsWith("/api/public/plugins/") ? action : null;
  }

  function setup(form) {
    form.dataset.bound = "1";
    const key = form.getAttribute("data-site-key");
    const msg = form.querySelector(".pb-msg");
    const button = form.querySelector('button[type="submit"]');
    const say = (text, bad) => {
      msg.textContent = text;
      msg.hidden = false;
      msg.dataset.bad = bad ? "1" : "";
    };
    const off = form.getAttribute("data-no-check") === "1";
    if (!key && !off) return notSetUp(form, say);
    const ts = off ? NO_CHECK : challenge(form, key);
    const showWho = anonymous(form);
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const address = addressOf(form);
      const photos = photosOf(form);
      if (!ts.token() || !address || !photos) return say(form.getAttribute("data-error"), true);
      button.disabled = true;
      fetch(address, {
        method: "POST",
        ...requestOf(JSON.stringify(bodyOf(form, ts.token())), photos),
      })
        .then((r) => {
          if (!r.ok) throw new Error(String(r.status));
          form.reset();
          showWho();
          say(form.getAttribute("data-thanks"), false);
        })
        .catch(() => say(form.getAttribute("data-error"), true))
        .then(() => {
          ts.reset();
          button.disabled = false;
        });
    });
  }
  forms.forEach(setup);
})();
