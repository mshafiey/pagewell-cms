import { describe, expect, it } from "vitest";
import { check } from "./secret-guard.mjs";

// Fake credentials are built from pieces so this file never holds a token-shaped string.
const fakeGithubToken = `ghp_${"a".repeat(36)}`;
const fakeKeyHeader = `-----BEGIN ${"PRIVATE"} KEY-----`;

/** @param {string} command */
const bash = (command) => check({ tool_name: "Bash", tool_input: { command } });

describe("secret guard: files", () => {
  it("blocks reading env and key files", () => {
    for (const file_path of [
      ".env",
      "apps/site/.env.local",
      ".dev.vars",
      "certs/server.pem",
      "data/site.db",
    ]) {
      expect(check({ tool_name: "Read", tool_input: { file_path } })).not.toBeNull();
    }
  });

  it("allows example files and normal source", () => {
    for (const file_path of [".env.example", ".dev.vars.example", "src/environment.ts", "docs/keys.md"]) {
      expect(check({ tool_name: "Read", tool_input: { file_path } })).toBeNull();
    }
  });

  it("blocks writing text that looks like a credential", () => {
    const content = `token = "${fakeGithubToken}"`;
    expect(check({ tool_name: "Write", tool_input: { file_path: "src/a.ts", content } })).not.toBeNull();
    const edits = [{ old_string: "x", new_string: fakeKeyHeader }];
    expect(check({ tool_name: "MultiEdit", tool_input: { file_path: "src/a.ts", edits } })).not.toBeNull();
  });

  it("blocks a search aimed at secret files", () => {
    expect(check({ tool_name: "Grep", tool_input: { pattern: "KEY", glob: ".env.local" } })).not.toBeNull();
  });
});

describe("secret guard: shell commands", () => {
  it("blocks commands that dump the environment or read secret files", () => {
    for (const command of ["env", "printenv HOME", "export -p", "pnpm test && env | sort", "cat .env"]) {
      expect(bash(command)).not.toBeNull();
    }
    expect(bash("npx wrangler secret list")).not.toBeNull();
    expect(bash(`echo ${fakeGithubToken} > token.txt`)).not.toBeNull();
  });

  it("allows normal development commands", () => {
    for (const command of ["pnpm check", "git status", "set -euo pipefail; pnpm test", "cp .env.example x"]) {
      expect(bash(command)).toBeNull();
    }
  });
});
