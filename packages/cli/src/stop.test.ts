import { EventEmitter } from "node:events";
import { describe, expect, it, vi } from "vitest";
import { lines } from "./cli.test-utils.js";
import { stopOnSignal } from "./stop.js";

function host() {
  const exit = vi.fn();
  return Object.assign(new EventEmitter(), { exit }) as unknown as NodeJS.Process & { exit: typeof exit };
}

describe("stopOnSignal", () => {
  it("closes the site on SIGTERM and exits 0", async () => {
    const process = host();
    const close = vi.fn(async () => {});
    stopOnSignal({ close }, lines().out, process);
    expect(close).not.toHaveBeenCalled();
    process.emit("SIGTERM", "SIGTERM");
    await vi.waitFor(() => expect(process.exit).toHaveBeenCalledWith(0));
  });

  it("exits 1 and says why when the site cannot close", async () => {
    const process = host();
    const printed = lines();
    stopOnSignal({ close: () => Promise.reject(new Error("disk is gone")) }, printed.out, process);
    process.emit("SIGINT", "SIGINT");
    await vi.waitFor(() => expect(process.exit).toHaveBeenCalledWith(1));
    expect(printed.text()).toBe("The site did not close cleanly: disk is gone");
  });
});
