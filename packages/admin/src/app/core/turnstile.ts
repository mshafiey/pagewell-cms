/** The stand-in token for a site without a captcha (local and test sites); a real site refuses it. */
export const NO_CAPTCHA = "none";

/** Cloudflare's official Turnstile script; the admin CSP allows exactly its origin. */
export const TURNSTILE_SCRIPT = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

type WidgetOptions = {
  sitekey: string;
  callback: (token: string) => void;
  "expired-callback": () => void;
  "error-callback": () => void;
};

export type TurnstileApi = {
  render(element: HTMLElement, options: WidgetOptions): string;
  reset(widgetId: string): void;
  remove(widgetId: string): void;
};

type ScriptHost = {
  head: { append(node: HTMLScriptElement): void };
  createElement(tag: "script"): HTMLScriptElement;
};

let loading: Promise<TurnstileApi> | null = null;

/** Adds the Turnstile script once and resolves with its API. A failed load can be tried again. */
export function loadTurnstile(
  doc: ScriptHost = document,
  win: { turnstile?: TurnstileApi } = window as { turnstile?: TurnstileApi },
): Promise<TurnstileApi> {
  loading ??= new Promise<TurnstileApi>((resolve, reject) => {
    const script = doc.createElement("script");
    script.src = TURNSTILE_SCRIPT;
    script.async = true;
    script.onload = () => (win.turnstile ? resolve(win.turnstile) : reject(new Error("No Turnstile")));
    script.onerror = () => reject(new Error("The bot check did not load"));
    doc.head.append(script);
  }).catch((err: unknown) => {
    loading = null;
    throw err;
  });
  return loading;
}
