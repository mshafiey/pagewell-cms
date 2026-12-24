import "@angular/compiler";
import { Injector, runInInjectionContext } from "@angular/core";
import { Router } from "@angular/router";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { Api, ApiError } from "./api";
import { Auth } from "./auth";

const ME = { userId: "1", username: "owner", email: null, role: "owner" };
const navigateByUrl = vi.fn();
let get: ReturnType<typeof vi.fn>;
let api: Api;
let auth: Auth;

beforeEach(() => {
  vi.useFakeTimers();
  navigateByUrl.mockReset();
  get = vi.fn();
  api = new Api();
  api.get = get as Api["get"];
  const injector = Injector.create({
    providers: [
      { provide: Api, useValue: api },
      { provide: Router, useValue: { navigateByUrl } },
    ],
  });
  auth = runInInjectionContext(injector, () => new Auth());
});
afterEach(() => vi.useRealTimers());

const arrive = async () => {
  const answer = auth.arrive();
  await vi.runAllTimersAsync();
  return answer;
};

it("keeps the person in after one retry when the server is busy or offline", async () => {
  for (const err of [
    new ApiError(429, "", ""),
    new ApiError(503, "", ""),
    new TypeError("Failed to fetch"),
  ]) {
    auth.busy.set(false);
    get.mockReset().mockRejectedValue(err);
    expect(await arrive()).toBe(true);
    expect([get.mock.calls.length, auth.busy(), auth.user()]).toEqual([2, true, null]);
  }
});

it("asks once and says nothing of a busy server when nobody is signed in", async () => {
  get.mockRejectedValue(new ApiError(401, "", ""));
  expect(await arrive()).toBe(false);
  expect([get.mock.calls.length, auth.busy()]).toEqual([1, false]);
});

it("is not busy any more once the server answers", async () => {
  auth.busy.set(true);
  get.mockResolvedValue(ME);
  await auth.check();
  expect([auth.busy(), auth.user()]).toEqual([false, ME]);
});

it("goes to sign in when a busy server later says the session ended", async () => {
  auth.busy.set(true);
  get.mockRejectedValue(new ApiError(401, "", ""));
  api.onUnauthorized();
  await vi.runAllTimersAsync();
  expect(navigateByUrl).toHaveBeenCalledWith("/login");
  expect(auth.busy()).toBe(false);
});
