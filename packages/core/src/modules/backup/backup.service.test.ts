import type { SiteExport } from "@pagewell/schemas";
import { beforeEach, describe, expect, it } from "vitest";
import { media, sessions, userPasswords } from "../../db/schema/index.js";
import type { TestDeps } from "../../testing/index.js";
import { aiAs, as, auditRows, contentTestDeps, USER } from "../content.test-utils.js";
import { BACKUP_SLOTS, backupKey, exportSitePart, runWeeklyBackup } from "./backup.service.js";

let t: TestDeps;
const KEY = "media/2026/01/01j00000000000000000000m01.webp";
const T0 = "2026-01-01T00:00:00.000Z";

beforeEach(async () => {
  t = await contentTestDeps();
  const { db } = t.deps;
  await db.insert(media).values({
    id: "01J00000000000000000000M01",
    key: KEY,
    filename: "a.webp",
    mimeType: "image/webp",
    size: 10,
    variants: [480],
    uploadedBy: USER,
    createdAt: T0,
  });
  await db.insert(userPasswords).values({ userId: USER, hash: "secret-hash", updatedAt: T0 });
  await db.insert(sessions).values({
    id: "s1",
    userId: USER,
    tokenHash: "secret-token",
    createdAt: T0,
    expiresAt: T0,
    lastSeenAt: T0,
  });
});

describe("exportSitePart", () => {
  it("returns each part's tables, and media files only in the media part", async () => {
    const site = await exportSitePart(t.deps, as("owner"), "site");
    expect(site).toMatchObject({ part: "site", exportedAt: T0, mediaFiles: [] });
    expect(site.tables.users).toHaveLength(2);
    const part = await exportSitePart(t.deps, as("admin"), "media");
    expect(part.mediaFiles).toEqual([KEY, KEY.replace(".webp", "-480.webp")]);
    expect((await auditRows(t, "site.export"))[0]).toMatchObject({ actorId: USER });
  });

  it("is for people who manage settings, never editors or the AI", async () => {
    await expect(exportSitePart(t.deps, as("editor"), "site")).rejects.toMatchObject({ code: "forbidden" });
    await expect(exportSitePart(t.deps, aiAs("owner"), "site")).rejects.toMatchObject({ code: "forbidden" });
  });
});

describe("runWeeklyBackup", () => {
  it("writes the export to the week's slot without secrets, and records it", async () => {
    const result = await runWeeklyBackup(t.deps);
    expect(result).toEqual({ key: backupKey(T0), media: 0, audit: 0 });
    const stored = t.storage.files.get(result.key);
    expect(stored?.http.contentType).toBe("application/json");
    const data = JSON.parse(new TextDecoder().decode(stored?.body)) as SiteExport;
    expect(data).toMatchObject({ format: "pagewell-export", version: 1, exportedAt: T0 });
    expect(data.mediaFiles).toContain(KEY);
    const text = JSON.stringify(data);
    for (const secret of ["secret-hash", "secret-token", "sessions", "user_passwords", "audit_log"]) {
      expect(text).not.toContain(secret);
    }
    expect((await auditRows(t, "site.backup"))[0]).toMatchObject({ actorType: "system" });
  });

  it("rotates over the slots, one per week", () => {
    const week = 7 * 86_400_000;
    const keys = Array.from({ length: BACKUP_SLOTS + 1 }, (_, i) =>
      backupKey(new Date(Date.parse(T0) + i * week).toISOString()),
    );
    expect(new Set(keys).size).toBe(BACKUP_SLOTS);
    expect(keys[0]).toBe(keys[BACKUP_SLOTS]);
    expect(keys[0]).toMatch(/^backups\/weekly-[0-3]\.json$/);
  });
});
