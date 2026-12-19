// PreToolUse hook: keeps secrets out of the AI's context and out of files.
// It is one layer only. The real protection is that secrets never enter the repo
// (see SECURITY.md); secret scanning in CI catches what gets past this hook.
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

/** Files that hold secrets or private data. Examples (`.env.example`) stay readable. */
const SECRET_PATHS = [
  /(^|[\\/])\.env(\.(?!example$)[^\\/]+)?$/,
  /(^|[\\/])\.dev\.vars(\.(?!example$)[^\\/]+)?$/,
  /\.(pem|key|p12|pfx|jks|keystore)$/i,
  /(^|[\\/])id_(rsa|dsa|ecdsa|ed25519)$/,
  /(^|[\\/])secrets?([\\/]|$)/i,
  /\.(sqlite3?|db)$/i,
];

/** Text that looks like a real credential. Kept to high-confidence formats. */
const SECRET_CONTENT = [
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /\bAKIA[0-9A-Z]{16}\b/,
  /\bgh[pousr]_[A-Za-z0-9]{36,}\b/,
  /\bgithub_pat_[A-Za-z0-9_]{60,}\b/,
  /\bnpm_[A-Za-z0-9]{36}\b/,
  /\bxox[abprs]-[A-Za-z0-9-]{10,}\b/,
  /\b[rs]k_live_[A-Za-z0-9]{16,}\b/,
  /\bsk-ant-[A-Za-z0-9_-]{20,}\b/,
  /\bAIza[0-9A-Za-z_-]{35}\b/,
  /\b\d{8,10}:AA[A-Za-z0-9_-]{33}\b/,
];

/** Shell commands that print the environment or the platform's secret store. */
const ENV_DUMPS = [
  /(^|[;&|(]|\$\()\s*(env|set|export -p|declare -x)\s*($|[;&|)>])/,
  /\bprintenv\b/,
  /\/proc\/[^\s]*\/environ\b/,
  /\bwrangler\s+secret\b/,
];

/**
 * @param {string} path
 * @returns {boolean}
 */
export function isSecretPath(path) {
  return SECRET_PATHS.some((re) => re.test(path));
}

/**
 * @param {string} text
 * @returns {boolean}
 */
export function hasSecretContent(text) {
  return SECRET_CONTENT.some((re) => re.test(text));
}

/**
 * Splits a shell command into rough words, enough to spot file names.
 * @param {string} command
 * @returns {string[]}
 */
function shellWords(command) {
  return command.split(/[\s;&|<>()'"`=]+/).filter(Boolean);
}

/**
 * @param {string} command
 * @returns {string | null}
 */
function checkCommand(command) {
  if (ENV_DUMPS.some((re) => re.test(command))) {
    return "This command would print environment variables or secrets.";
  }
  const word = shellWords(command).find(isSecretPath);
  if (word) return `This command touches "${word}", a file that may hold secrets.`;
  if (hasSecretContent(command)) return "This command contains text that looks like a credential.";
  return null;
}

/**
 * Returns why a tool call must be blocked, or null when it may run.
 * @param {{ tool_name?: string, tool_input?: Record<string, unknown> }} input
 * @returns {string | null}
 */
export function check(input) {
  const tool = input.tool_name ?? "";
  const args = input.tool_input ?? {};
  /** @param {string} key */
  const text = (key) => (typeof args[key] === "string" ? args[key] : "");

  if (tool === "Bash") return checkCommand(text("command"));

  const path = text("file_path") || text("notebook_path") || text("path");
  if (path && isSecretPath(path)) return `"${path}" may hold secrets. Ask the person to handle it.`;
  if (tool === "Grep" && isSecretPath(text("glob")))
    return "This search targets files that may hold secrets.";

  const edits = Array.isArray(args.edits) ? args.edits : [];
  const written = [text("content"), text("new_string"), text("new_source")]
    .concat(edits.map((edit) => (typeof edit?.new_string === "string" ? edit.new_string : "")))
    .join("\n");
  if (hasSecretContent(written)) {
    return "The new text looks like a credential. Secrets belong in the platform's secret store.";
  }
  return null;
}

function main() {
  let input = {};
  try {
    input = JSON.parse(readFileSync(0, "utf8") || "{}");
  } catch {
    // Unreadable input: nothing to check.
  }
  const reason = check(input);
  if (reason) {
    process.stderr.write(`Blocked by the secret guard: ${reason}\n`);
    process.exit(2);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
