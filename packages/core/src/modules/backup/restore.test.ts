// What a weekly backup must hold: every table is decided on, and the rows can be put back into an empty site.
import type { SiteExport } from "@pagewell/schemas";
import { getTableName, isTable } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import * as schema from "../../db/schema/index.js";
import { memoryStorage } from "../../ports/storage.js";
import { createTestDeps, type TestDeps } from "../../testing/index.js";
import { applySiteDraft } from "../site-draft/apply.service.js";
import { getSiteLists } from "../site-draft/lists.service.js";
import { createSiteEnv, owner, type SiteEnv } from "../site-draft/site-draft.test-utils.js";
import { EXPORT_PART_NAMES, readExportPart } from "./backup.repo.js";
import { runWeeklyBackup } from "./backup.service.js";
import { restoreTables } from "./restore.test-utils.js";

/** Left out on purpose. A new table fails the test below until it is exported or named here with its reason. */
const NOT_EXPORTED = [
  // Secrets and sign-in state.
  ...["sessions", "user_passwords", "totp_secrets", "passkeys", "login_links", "auth_challenges"],
  ...["recovery_codes", "external_identities", "login_failures", "preview_links"],
  ...["oauth_clients", "oauth_grants", "audit_log"],
  // The webhook's encrypted secret and the changes waiting to be sent (ADR 0063).
  ...["webhook", "webhook_outbox"],
  // Filled by migrations.
  ...["roles", "content_types"],
  // Only a counter for the page cache.
  "site_version",
  // History of older versions and finished or waiting AI work; the live content itself is exported.
  ...["revisions", "proposals", "ai_notes"],
  // Guests' answers to shared drafts: review history in a guest's own words.
  "guest_answers",
  // The open site preview: without its steps it could not be applied.
  ...["site_draft", "site_draft_steps", "site_draft_step_parts", "site_applied", "site_applied_parts"],
];

const LIST = "01JC0000000000000000000E90";
const tables = Object.values(schema).filter((value) => isTable(value));
let site: SiteEnv;
let empty: TestDeps;
beforeAll(async () => {
  site = await createSiteEnv();
  empty = await createTestDeps();
});

describe("weekly backup", () => {
  it("decides on every table of the database", async () => {
    const exported: string[] = [];
    for (const part of EXPORT_PART_NAMES) {
      exported.push(...Object.keys(await readExportPart(site.deps.db, part)));
    }
    expect([...exported, ...NOT_EXPORTED].sort()).toEqual(tables.map((t) => getTableName(t)).sort());
  });

  it("brings lists and the look back into an empty site", async () => {
    const { step } = await site.change([
      {
        op: "add_list",
        id: LIST,
        type: "prices",
        texts: { en: { name: "Our prices" }, fa: { name: "قیمت‌ها" } },
      },
    ]);
    await applySiteDraft(site.deps, owner, step);

    const storage = memoryStorage();
    const { key } = await runWeeklyBackup({ ...site.deps, storage });
    const data = JSON.parse(new TextDecoder().decode(storage.files.get(key)?.body)) as SiteExport;

    const { db } = empty.deps;
    await db.delete(schema.users);
    await restoreTables(db, data.tables);

    for (const part of EXPORT_PART_NAMES) {
      expect(await readExportPart(db, part)).toEqual(await readExportPart(site.deps.db, part));
    }
    expect(await db.select().from(schema.lists)).toHaveLength(1);
    expect(await getSiteLists(empty.deps, owner)).toEqual(await getSiteLists(site.deps, owner));
  });
});
