import type { LogLevel, LogSink } from "../logger.js";

export type LogEntry = { level: LogLevel; record: Record<string, unknown> };

/** Test fake: a `LogSink` that keeps every line, parsed. */
export function memoryLogSink(): { sink: LogSink; readonly entries: readonly LogEntry[] } {
  const entries: LogEntry[] = [];
  return {
    entries,
    sink: (level, line) => {
      entries.push({ level, record: JSON.parse(line) as Record<string, unknown> });
    },
  };
}
