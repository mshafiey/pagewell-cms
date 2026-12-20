import { coreMigrations, migrate } from "@pagewell/core/db";
import { DB_CONTRACT } from "@pagewell/core/testing";
import { describe, it } from "vitest";
import { d1Db } from "./d1.js";
import { localSite } from "./local.test-utils.js";

describe("the Db contract on local D1", () => {
  it.each(DB_CONTRACT.map((check) => [check.name, check] as const))("%s", async (_name, check) => {
    const site = await localSite();
    try {
      const db = d1Db(site.env.DB);
      await migrate(db, coreMigrations);
      await check.run(db);
    } finally {
      await site.dispose();
    }
  });
});
