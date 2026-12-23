import { HrefSchema, type MenuTarget } from "@pagewell/schemas";
import { describe, expect, it } from "vitest";
import {
  FRONT,
  hrefOf,
  type LinkOptions,
  linkKind,
  linkTitle,
  mapLink,
  phoneLink,
  targetOf,
} from "./links.logic";

const options: LinkOptions = {
  address: "Hafenstr. 1, Hamburg",
  phone: "+49 (40) 12 34",
  items: [
    {
      kind: "page",
      id: "H",
      name: "Home",
      texts: [{ locale: "en", slug: "home", title: "Home" }],
      isHome: true,
    },
    {
      kind: "page",
      id: "A",
      name: "About",
      texts: [
        { locale: "en", slug: "about", title: "About us" },
        { locale: "fa", slug: "درباره", title: "درباره ما" },
      ],
    },
    { kind: "post", id: "P", name: "Hello", texts: [{ locale: "en", slug: "hello", title: "Hello" }] },
    { kind: "category", id: "C", name: "Events", texts: [{ locale: "en", slug: "events", title: "Events" }] },
  ],
};
const page = (id: string): MenuTarget => ({ kind: "page", id });

describe("links", () => {
  it.each([
    ["/en/about/", page("A")],
    ["/fa/درباره/", page("A")],
    [`/fa/${encodeURIComponent("درباره")}/`, page("A")],
    ["/en/", page("H")],
    ["/en/hello/", { kind: "post", id: "P" }],
    ["/en/category/events/", { kind: "category", id: "C" }],
    ["/en/events/", { kind: "url", href: "/en/events/" }],
    ["/en/about/?x=1", { kind: "url", href: "/en/about/?x=1" }],
    ["/en/%zz/", { kind: "url", href: "/en/%zz/" }],
    ["https://x.test/", { kind: "url", href: "https://x.test/" }],
    ["", null],
  ])("knows what %s opens", (href, target) => {
    expect(targetOf(href, options)).toEqual(target);
  });

  it("gives every language its own address, else the main one", () => {
    expect(hrefOf(page("A"), "fa", "en", options)).toBe("/fa/درباره/");
    expect(hrefOf({ kind: "post", id: "P" }, "fa", "en", options)).toBe("/en/hello/");
    expect(hrefOf(page("H"), "fa", "en", options)).toBe("/fa/");
    expect(hrefOf({ kind: "category", id: "C" }, "en", "en", options)).toBe("/en/category/events/");
    expect(hrefOf(page("gone"), "en", "en", options)).toBeUndefined();
    expect(hrefOf(FRONT, "fa", "en", options)).toBe("/fa/");
    expect(targetOf("/fa/", { items: [] })).toEqual(FRONT);
    expect(linkTitle(page("A"), "fa", options)).toBe("درباره ما");
  });

  it("makes map and phone links that the website accepts", () => {
    const phone = phoneLink(options.phone);
    expect(phone).toBe("tel:+49401234");
    expect(phoneLink("call us")).toBe("");
    for (const href of [phone, mapLink(options.address)])
      expect(HrefSchema.safeParse(href).success).toBe(true);
    const kinds = [null, page("A"), FRONT, ...[phone, mapLink("x"), "https://x.test"].map(url)].map(linkKind);
    expect(kinds).toEqual(["nothing", "site", "site", "phone", "map", "web"]);
  });
});
const url = (href: string): MenuTarget => ({ kind: "url", href });
