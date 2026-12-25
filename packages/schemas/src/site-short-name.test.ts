import { expect, it } from "vitest";
import { siteShortName } from "./site-short-name.js";

it.each([
  ["motest.example.com", "Motest"],
  ["example.com", "Example"],
  ["www.blue-door.example", "Blue door"],
  ["localhost:8787", "Localhost"],
])("makes a name to say from %s", (host, name) => {
  expect(siteShortName(host)).toBe(name);
});
