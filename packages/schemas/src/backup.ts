import { z } from "zod";

/** The three parts of "Export all": one request each, joined by the admin into one file. */
export const ExportPartSchema = z.enum(["site", "content", "media"]);
export type ExportPart = z.infer<typeof ExportPartSchema>;

export const ExportPartQuerySchema = z.object({ part: ExportPartSchema });

/** One part of an export, as `GET /api/admin/export?part=` returns it. */
export type SiteExportPart = {
  part: ExportPart;
  exportedAt: string;
  tables: Record<string, unknown[]>;
  /** Storage keys (originals and variants) of the media rows; only in the `media` part. The files stay in storage. */
  mediaFiles: string[];
};

/** A whole-site export file: the scheduled backup and the admin's "Export all". */
export type SiteExport = {
  format: "pagewell-export";
  version: 1;
  exportedAt: string;
  tables: Record<string, unknown[]>;
  mediaFiles: string[];
};
