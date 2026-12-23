import { Injectable, signal } from "@angular/core";

type Mode = "light" | "dark";
const KEY = "pagewell-admin-theme";

/** Light or dark: `data-theme` on `<html>`. This browser remembers the choice; before one, the computer's own setting counts. */
@Injectable({ providedIn: "root" })
export class ColorMode {
  readonly mode = signal<Mode>(startMode());

  constructor() {
    this.show(this.mode());
  }

  toggle(): void {
    const next = this.mode() === "dark" ? "light" : "dark";
    this.mode.set(next);
    this.show(next);
    try {
      localStorage.setItem(KEY, next);
    } catch {
      // The browser blocks storage: the choice lasts until the page is loaded again.
    }
  }

  private show(mode: Mode): void {
    document.documentElement.setAttribute("data-theme", mode);
  }
}

function startMode(): Mode {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === "light" || saved === "dark") return saved;
  } catch {
    // The browser blocks storage.
  }
  return matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}
