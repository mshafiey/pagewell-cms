export type LogLevel = "info" | "warn" | "error";
export type LogFields = Record<string, unknown>;
export type Logger = Record<LogLevel, (message: string, fields?: LogFields) => void>;
/** Where JSON log lines go. The adapter passes one; defaults to `console`. */
export type LogSink = (level: LogLevel, line: string) => void;

// Field names that may hold secrets (incl. JWT headers and session ids). Values are replaced.
const SECRET_KEY =
  /secret|token|password|passwd|authorization|cookie|api[-_]?key|private|otp|credential|jwt|session|bearer|signature|hmac|salt|dsn|connection[-_]?string|^sid$|^auth$/i;
const MAX_DEPTH = 4;

// Secrets inside free text (a message, an error text, a URL): bearer tokens, JWTs, `token=...` pairs.
const SECRET_TEXT =
  /\bBearer\s+[\w.~+/=-]+|\beyJ[\w-]+\.[\w-]+(\.[\w-]*)?|\b(token|secret|password|key|signature)=[^\s&"']+/gi;

/** Replaces token-looking parts of a text. Field names are handled by `redact`. */
export const scrub = (text: string) => text.replace(SECRET_TEXT, "[redacted]");

// Drizzle ends the message of a failed query with its bound values ("\nparams: a@b.c,<hash>,…"):
// emails, password hashes, message text. The SQL before it has only placeholders and is kept.
const withoutQueryValues = (message: string) => message.split("\nparams:")[0] ?? message;

export function redact(value: unknown, depth = 0): unknown {
  if (value instanceof Error) return { name: value.name, message: scrub(withoutQueryValues(value.message)) };
  if (typeof value === "string") return scrub(value);
  if (typeof value === "bigint") return value.toString();
  if (value === null || typeof value !== "object") return value;
  if (depth >= MAX_DEPTH) return "[depth]";
  if (Array.isArray(value)) return value.map((v) => redact(v, depth + 1));
  const out: LogFields = {};
  for (const [key, v] of Object.entries(value)) {
    out[key] = SECRET_KEY.test(key) ? "[redacted]" : redact(v, depth + 1);
  }
  return out;
}

const consoleSink: LogSink = (level, line) => console[level](line);

/**
 * One logger per request: every line is JSON and carries the request id.
 * Never throws (hooks log inside `catch`), so odd values fall back to a fixed line.
 */
export function createLogger(requestId: string, sink: LogSink = consoleSink): Logger {
  const write =
    (level: LogLevel) =>
    (message: string, fields: LogFields = {}) => {
      let line: string;
      try {
        line = JSON.stringify({
          ...(redact(fields) as LogFields),
          level,
          message: scrub(message),
          requestId,
        });
      } catch {
        line = JSON.stringify({
          level,
          message: scrub(message),
          requestId,
          logError: "fields not serializable",
        });
      }
      sink(level, line);
    };
  return { info: write("info"), warn: write("warn"), error: write("error") };
}
