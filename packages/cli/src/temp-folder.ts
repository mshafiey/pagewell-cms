import { rmSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const SIGNALS = ["SIGINT", "SIGTERM"] as const;

/**
 * Runs `task` with a private folder that is gone afterwards, also after Ctrl-C or a stop signal: it can hold people's
 * names, messages and email addresses.
 */
export async function withTempFolder<T>(task: (folder: string) => Promise<T>): Promise<T> {
  const folder = await mkdtemp(join(tmpdir(), "pagewell-"));
  const stop = (signal: NodeJS.Signals) => {
    rmSync(folder, { recursive: true, force: true });
    ignoreSignals();
    // Without a handler the signal ends the process as usual.
    process.kill(process.pid, signal);
  };
  const ignoreSignals = () => {
    for (const signal of SIGNALS) process.off(signal, stop);
  };
  for (const signal of SIGNALS) process.on(signal, stop);
  try {
    return await task(folder);
  } finally {
    ignoreSignals();
    await rm(folder, { recursive: true, force: true });
  }
}
