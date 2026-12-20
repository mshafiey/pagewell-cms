import { describe, expect, it } from "vitest";
import type { Db } from "../db/db.js";
import { DB_CONTRACT } from "./db-contract.js";
import { createTestDb } from "./index.js";

describe("DB_CONTRACT", () => {
  it("fails a driver that breaks the contract", async () => {
    const db = await createTestDb();
    // A driver whose batch forgets to roll back: the second statement's failure leaves the first row.
    const broken = new Proxy(db, {
      get: (target, key) =>
        key === "batch"
          ? async (items: readonly { run(): Promise<unknown> }[]) => {
              for (const item of items) await item.run();
            }
          : Reflect.get(target, key),
    }) as Db;
    const check = DB_CONTRACT.find((c) => c.name.startsWith("a batch writes nothing"));
    await expect(check?.run(broken)).rejects.toThrow("users: expected 1, got 2");
  });
});
