import { CONSENT_TEXTS } from "./consent-texts.js";
import { GOOGLE } from "./hosts.js";
import { MEASUREMENT_ID } from "./settings.js";

// The page script for Google Analytics, served by the site as a file (ADR 0081). It is text, not a function
// turned into text: bundlers rewrite functions, and the rewritten code would not run on its own.

const STYLE = `
.pw-consent{position:fixed;inset-inline:1rem;inset-block-end:1rem;z-index:50;max-inline-size:44rem;margin-inline:auto;
max-block-size:calc(100vh - 2rem);overflow:auto;padding:1rem;display:flex;flex-wrap:wrap;gap:.75rem;font:inherit;border:1px solid currentColor;border-radius:.5rem;
background:var(--brand-background,#fff);color:var(--brand-ink,#111)}
.pw-consent p{margin:0;flex:1 1 100%}
.pw-consent button{font:inherit;padding:.5rem 1rem;color:inherit;background:none;border:1px solid currentColor;
border-radius:.25rem;cursor:pointer}
.pw-consent-change{display:block;margin:1rem auto;font:inherit;font-size:.875rem;color:inherit;background:none;
border:0;text-decoration:underline;cursor:pointer}
.pw-consent-change[hidden]{display:none}`;

/**
 * Asks once, remembers the answer in this browser, and loads Google only after a yes. The button at the end
 * of the page asks again; a no after a yes stops Google, deletes its cookies and loads the page anew.
 */
export const CONSENT_SCRIPT = `(() => {
  const id = document.currentScript?.dataset.measurementId ?? "";
  if (!${MEASUREMENT_ID}.test(id)) return;
  const texts = ${JSON.stringify(CONSENT_TEXTS)};
  const text = (key) => texts[key][document.documentElement.lang] ?? Object.values(texts[key])[0];
  const KEY = "pw-analytics-consent";
  let answer = null;
  try {
    answer = localStorage.getItem(KEY);
  } catch {
    // Storage is blocked: the visitor is asked on every page.
  }

  const make = (tag, className, words) => {
    const el = document.createElement(tag);
    el.className = className;
    el.textContent = words;
    if (tag === "button") el.type = "button";
    return el;
  };

  function loadGoogle() {
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () {
      window.dataLayer.push(arguments);
    };
    const ads = { ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied" };
    window.gtag("consent", "default", { ...ads, analytics_storage: "granted" });
    window.gtag("js", new Date());
    window.gtag("config", id, { allow_google_signals: false, allow_ad_personalization_signals: false });
    const script = document.createElement("script");
    script.async = true;
    script.src = "https://${GOOGLE.script}/gtag/js?id=" + id;
    document.head.append(script);
  }

  function stopGoogle() {
    window["ga-disable-" + id] = true;
    const names = ["_ga", "_ga_" + id.slice(2)];
    const parts = location.hostname.split(".");
    // Google sets its cookies on the widest domain the browser allows, so try each one.
    const domains = ["", ...parts.map((_, i) => "; domain=" + parts.slice(i).join("."))];
    for (const name of names)
      for (const domain of domains) document.cookie = name + "=; max-age=0; path=/" + domain;
    location.reload();
  }

  function decide(next) {
    const before = answer;
    answer = next;
    try {
      localStorage.setItem(KEY, next);
    } catch {
      // Not remembered: asked again on the next page.
    }
    if (next === "yes" && before !== "yes") loadGoogle();
    if (next === "no" && before === "yes") stopGoogle();
  }

  const change = make("button", "pw-consent-change", text("change"));

  function ask(focus) {
    if (document.querySelector(".pw-consent")) return;
    const box = make("section", "pw-consent", "");
    box.setAttribute("aria-label", "Google Analytics");
    const option = (key) => {
      const button = make("button", "", text(key));
      button.addEventListener("click", () => {
        box.remove();
        change.hidden = false;
        change.focus({ preventScroll: true });
        decide(key);
      });
      return button;
    };
    box.append(make("p", "", text("question")), option("yes"), option("no"));
    document.body.append(box);
    if (focus) box.querySelector("button").focus();
  }

  document.head.append(make("style", "", ${JSON.stringify(STYLE)}));
  (document.querySelector("body > footer") ?? document.body).append(change);
  change.addEventListener("click", () => ask(true));
  if (answer === "yes") loadGoogle();
  else if (answer !== "no") {
    change.hidden = true;
    ask(false);
  }
})();
`;
