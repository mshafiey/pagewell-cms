import { Injectable, inject, signal } from "@angular/core";
import type { Locale } from "@pagewell/schemas";
import { useSiteLanguages } from "../shared/site-languages";
import { Api } from "./api";
import { readSettings } from "./site-locales";

/** The name and languages of the website, read once for the menu and the screens that show them. */
@Injectable({ providedIn: "root" })
export class Site {
  private readonly api = inject(Api);
  /** The name in the main language. */
  readonly name = signal("Pagewell");
  /** The languages, the main one first. */
  readonly locales = signal<Locale[]>([]);

  /** To call again after a change. The menu works without the name if it cannot load. */
  async load(): Promise<void> {
    try {
      const { settings, locales } = await readSettings(this.api);
      const main = settings.siteName.find((n) => n.locale === settings.defaultLocale) ?? settings.siteName[0];
      this.name.set(main?.name || "Pagewell");
      this.locales.set(locales);
      useSiteLanguages(settings);
    } catch {
      // The names of before stay.
    }
  }
}
