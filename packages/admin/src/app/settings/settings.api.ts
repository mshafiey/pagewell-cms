import type { ExportPart, SiteExport, SiteExportPart, UpdateSettingsInput } from "@pagewell/schemas";
import type { Api } from "../core/api";
import { type SiteSettings, withLocales } from "../core/site-locales";

/** Saves the keys that are sent; the other settings stay. */
export const saveSettings = async (api: Api, input: UpdateSettingsInput): Promise<SiteSettings> =>
  withLocales(await api.put<Omit<SiteSettings, "locales">>("settings", input));

const PARTS: readonly ExportPart[] = ["site", "content", "media"];

/** The whole site in one file, like the weekly backup: the server gives it in three parts. */
export async function exportSite(api: Api): Promise<SiteExport> {
  const parts: SiteExportPart[] = [];
  for (const part of PARTS) parts.push(await api.get<SiteExportPart>(`export?part=${part}`));
  return {
    format: "pagewell-export",
    version: 1,
    exportedAt: parts[0]?.exportedAt ?? "",
    tables: Object.assign({}, ...parts.map((p) => p.tables)),
    mediaFiles: parts.flatMap((p) => p.mediaFiles),
  };
}
