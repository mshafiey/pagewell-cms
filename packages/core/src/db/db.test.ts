import { describe, expect, it } from "vitest";
import { DB_CONTRACT } from "../testing/db-contract.js";
import { createTestDb } from "../testing/index.js";
import { runBatch } from "./db.js";

describe("the Db contract on Node SQLite in memory", () => {
  it.each(DB_CONTRACT.map((check) => [check.name, check] as const))("%s", async (_name, check) => {
    await check.run(await createTestDb());
  });
});

describe("batch", () => {
  it("offers no interactive transactions", async () => {
    const db = await createTestDb();
    await expect(db.transaction(async () => undefined)).rejects.toThrow("db.batch");
  });

  it("refuses an empty batch", async () => {
    const db = await createTestDb();
    expect(() => runBatch(db, [])).toThrow(RangeError);
  });
});
