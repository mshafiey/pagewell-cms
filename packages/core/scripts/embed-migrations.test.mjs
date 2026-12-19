import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { GEN_FILE, renderMigrations } from "./embed-migrations.mjs";

it("keeps the embedded migrations in step with the SQL files", () => {
  expect(readFileSync(GEN_FILE, "utf8"), "run `pnpm --filter @pagewell/core db:embed`").toBe(
    renderMigrations(),
  );
});
