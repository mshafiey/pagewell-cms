import { defineConfig } from "drizzle-kit";

// `pnpm db:generate` writes the next migration from the schema; `db:embed` then copies the SQL
// into `src/db/migrations.gen.ts`, so migrations ship as strings (no file system on Workers).
export default defineConfig({
  dialect: "sqlite",
  schema: "./src/db/schema/index.ts",
  out: "./migrations",
});
