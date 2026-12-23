import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { afterTyping, TYPING_MS } from "./after-typing";

describe("afterTyping", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("runs once, a moment after the last key", () => {
    const work = vi.fn();
    const typed = afterTyping(work);
    typed();
    vi.advanceTimersByTime(TYPING_MS - 1);
    typed();
    vi.advanceTimersByTime(TYPING_MS - 1);
    expect(work).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(work).toHaveBeenCalledTimes(1);
  });

  it("drops a waiting run when cancelled", () => {
    const work = vi.fn();
    const typed = afterTyping(work);
    typed();
    typed.cancel();
    vi.advanceTimersByTime(TYPING_MS * 2);
    expect(work).not.toHaveBeenCalled();
  });
});
