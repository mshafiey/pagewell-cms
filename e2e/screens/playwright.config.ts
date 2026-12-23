import { defineConfig } from "playwright/test";

/** The screens of the admin, each test through clicks only. One worker: the tests share one site. */
export default defineConfig({
  testDir: ".",
  globalSetup: "./setup.ts",
  timeout: 25_000,
  expect: { timeout: 6_000 },
  workers: 1,
  reporter: "list",
  outputDir: "../../node_modules/.cache/pagewell-screens",
  use: { viewport: { width: 1440, height: 900 }, actionTimeout: 7_000 },
});
