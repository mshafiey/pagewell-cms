import { expect, test } from "vitest";
import { screenOfLink } from "./screen-link";

const click = (href: string, more: object = {}, link: object = {}) =>
  ({
    button: 0,
    target: { closest: () => ({ href, target: "", hasAttribute: () => false, ...link }) },
    ...more,
  }) as unknown as MouseEvent;
const base = "https://shop.example/admin/";

test("a link to a screen gives the router's path, with and without the admin's own address", () => {
  expect(screenOfLink(click("https://shop.example/admin/apps/shop/orders?a=1"), base)).toBe(
    "/apps/shop/orders?a=1",
  );
  expect(screenOfLink(click("https://admin.shop.example/media"), "https://admin.shop.example/")).toBe(
    "/media",
  );
});

test("the browser keeps every other click", () => {
  const screen = "https://shop.example/admin/media";
  expect(screenOfLink(click("https://shop.example/en/"), base)).toBeNull();
  expect(screenOfLink(click("https://other.example/admin/media"), base)).toBeNull();
  expect(screenOfLink(click(screen, {}, { target: "_blank" }), base)).toBeNull();
  expect(screenOfLink(click(screen, {}, { hasAttribute: () => true }), base)).toBeNull();
  expect(screenOfLink(click(screen, { ctrlKey: true }), base)).toBeNull();
  expect(screenOfLink(click(screen, { button: 1 }), base)).toBeNull();
  expect(
    screenOfLink({ button: 0, target: { closest: () => null } } as unknown as MouseEvent, base),
  ).toBeNull();
});
