import { defineConfig } from "vitest/config";

export default defineConfig({
  // Tests run in Vite's server mode, so the condition goes under `ssr`. Workspace packages then resolve
  // to their TypeScript source and tests need no build first (ADR 0013).
  ssr: { resolve: { conditions: ["@pagewell/source"] } },
  test: {
    include: [
      "packages/*/src/**/*.test.ts",
      "packages/*/scripts/*.test.mjs",
      "plugins/*/src/**/*.test.ts",
      ".claude/hooks/*.test.mjs",
    ],
    reporters: ["dot"],
  },
});
