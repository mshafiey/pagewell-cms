// The visitor forms of live pages: contact, newsletter sign-up, and requests (sent as one contact
// message). Adds the bot check (Cloudflare Turnstile) and posts JSON to the public API. No framework, no
// inline script (CSP). The page loads it once per form, so each form is bound only once.
(() => {
  const TURNSTILE = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
  const forms = document.querySelectorAll(
    'form:is([data-pw-form="request"],[data-pw-form="contact"],[data-pw-form="newsletter"]):not([data-bound])',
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

  function bodyOf(form, token) {
    const get = (name) => form.querySelector(`[name="${name}"]`)?.value ?? "";
    const body = { email: get("email"), locale: get("locale"), captchaToken: token, website: get("website") };
    if (form.getAttribute("data-pw-form") === "newsletter") return body;
    return { ...body, name: get("name"), message: message(form) };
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
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      if (!ts.token()) return say(form.getAttribute("data-error"), true);
      const signup = form.getAttribute("data-pw-form") === "newsletter";
      button.disabled = true;
      fetch(signup ? "/api/public/newsletter" : "/api/public/contact", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(bodyOf(form, ts.token())),
      })
        .then((r) => {
          if (!r.ok) throw new Error(String(r.status));
          form.reset();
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
