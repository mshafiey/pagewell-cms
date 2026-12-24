import { firstValueFrom, of, throwError } from "rxjs";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { PreloadScreens } from "./preload";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const run = (load: () => ReturnType<typeof of>) =>
  firstValueFrom(new PreloadScreens().preload({}, load), { defaultValue: "nothing" });

it("loads a screen a moment after the first one", async () => {
  const load = vi.fn(() => of("screen"));
  const loaded = run(load);
  expect(load).not.toHaveBeenCalled();
  await vi.runAllTimersAsync();
  expect(await loaded).toBe("screen");
});

it("leaves a failed load to the click", async () => {
  const loaded = run(() => throwError(() => new Error("offline")));
  await vi.runAllTimersAsync();
  expect(await loaded).toBe("nothing");
});

it("loads nothing ahead for people who save data", async () => {
  vi.stubGlobal("navigator", { connection: { saveData: true } });
  const load = vi.fn(() => of("screen"));
  expect(await run(load)).toBe("nothing");
  expect(load).not.toHaveBeenCalled();
});
