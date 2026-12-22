import { coreMigrations, migrate } from "@pagewell/core/db";
import { DB_CONTRACT } from "@pagewell/core/testing";
import { afterEach, beforeEach, describe, it } from "vitest";
import { d1Db } from "./d1.js";
import { type LocalSite, localSite } from "./local.test-utils.js";

describe("the Db contract on local D1", () => {
  let site: LocalSite;
  // Starting the runtime and its tables takes most of the time, so it does not count as test time.
  beforeEach(async () => {
    site = await localSite();
    await migrate(d1Db(site.env.DB), coreMigrations);
  });
  afterEach(() => site.dispose());

  it.each(DB_CONTRACT.map((check) => [check.name, check] as const))("%s", async (_name, check) => {
    await check.run(d1Db(site.env.DB));
  });
});
