// The parts of the page in the editor's frame: elements that carry their address in `data-r`.

const PART = "[data-r]";

/** Not `instanceof Element`: the target comes from the frame's realm. */
export const elementAt = (e: Event): Element | null =>
  typeof (e.target as Element | null)?.closest === "function" ? (e.target as Element) : null;

export const partAt = (e: Event): HTMLElement | null => elementAt(e)?.closest<HTMLElement>(PART) ?? null;

/** Every visible place that shows this part: the site name is on a page twice. */
export function twins(doc: Document | null, address: string): HTMLElement[] {
  return [...(doc?.querySelectorAll<HTMLElement>(PART) ?? [])].filter(
    (el) => el.dataset.r === address && el.getClientRects().length > 0,
  );
}

/** The addresses of the parts around this one, outermost first. */
export function partsAround(el: HTMLElement): string[] {
  const around: string[] = [];
  let up = el.parentElement?.closest<HTMLElement>(PART);
  while (up) {
    const address = up.dataset.r ?? "";
    if (address !== el.dataset.r) around.unshift(address);
    up = up.parentElement?.closest<HTMLElement>(PART);
  }
  return around;
}

/** A section that draws nothing (no photo, no post yet) would leave nothing to click: it becomes a box with its name. */
export function noteEmpty(el: HTMLElement, note: (address: string) => string): void {
  const address = el.dataset.r ?? "";
  if (!/^s:[^.]+$/.test(address) || el.classList.contains("pw-none")) return;
  if (el.textContent?.trim() || el.querySelector("img,svg,iframe,input")) return;
  el.classList.add("pw-none");
  el.dataset.none = note(address);
}

/**
 * Typing on the page itself (31.11): only where the element shows exactly the stored words, so nothing else in it
 * can change. Enter or Escape ends it, like leaving the field.
 */
export function startTyping(el: HTMLElement, words: string, typed: (text: string) => void, done: () => void) {
  if (el.children.length > 0 || el.textContent?.trim() !== words.trim() || words.includes("\n")) return false;
  try {
    el.contentEditable = "plaintext-only";
  } catch {
    return false; // An older browser: the panel still has the words.
  }
  el.focus();
  const onInput = () => typed(el.textContent ?? "");
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Escape" || e.key === "Enter") {
      e.preventDefault();
      el.blur();
    }
  };
  const end = () => {
    el.contentEditable = "false";
    el.removeEventListener("input", onInput);
    el.removeEventListener("keydown", onKey);
    done();
  };
  el.addEventListener("input", onInput);
  el.addEventListener("keydown", onKey);
  el.addEventListener("blur", end, { once: true });
  return true;
}

/** Where a part of the frame's page is on the admin's screen. */
export function onScreen(el: HTMLElement, frame: HTMLIFrameElement, scale: number) {
  const at = frame.getBoundingClientRect();
  const box = el.getBoundingClientRect();
  return {
    left: at.left + box.left * scale,
    right: at.left + box.right * scale,
    top: at.top + box.top * scale,
    bottom: at.top + box.bottom * scale,
  };
}
