import { Injectable, inject, signal } from "@angular/core";
import type {
  ExportPart,
  Settings,
  SiteExport,
  SiteExportPart,
  UpdateSettingsInput,
} from "@pagewell/schemas";
import { firstValueFrom } from "rxjs";
import { ApiClient } from "../../core/api-client";
import { useSiteLanguages } from "../../shared/site-languages";

/** Type-only schema imports: the shell uses this store, so Zod must stay out of the first bundle. */
export const EXPORT_PARTS: readonly ExportPart[] = ["site", "content", "media"];

interface Snapshot {
  version: string;
  settings: Settings;
}

@Injectable({ providedIn: "root" })
export class SettingsStore {
  private readonly api = inject(ApiClient);
  readonly settings = signal<Settings | null>(null);
  readonly error = signal<string | null>(null);

  async load(): Promise<void> {
    this.error.set(null);
    try {
      this.use((await firstValueFrom(this.api.get<Snapshot>("settings"))).settings);
    } catch {
      this.error.set("Could not load settings.");
    }
  }

  /** Saves only the given keys. A change visitors can see bumps the live site version. */
  async save(input: UpdateSettingsInput): Promise<void> {
    const snap = await firstValueFrom(this.api.put<Snapshot>("settings", input));
    this.use(snap.settings);
  }

  private use(settings: Settings): void {
    this.settings.set(settings);
    useSiteLanguages(settings);
  }

  /** "Export all": fetches the three parts and joins them into one JSON file (docs/runbooks/rollback.md). */
  async exportAll(): Promise<Blob> {
    const parts = await Promise.all(
      EXPORT_PARTS.map((part) => firstValueFrom(this.api.get<SiteExportPart>(`export?part=${part}`))),
    );
    const file: SiteExport = {
      format: "pagewell-export",
      version: 1,
      exportedAt: parts[0]?.exportedAt ?? new Date().toISOString(),
      tables: Object.assign({}, ...parts.map((p) => p.tables)),
      mediaFiles: parts.flatMap((p) => p.mediaFiles),
    };
    return new Blob([JSON.stringify(file)], { type: "application/json" });
  }
}
