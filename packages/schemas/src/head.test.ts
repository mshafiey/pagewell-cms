import { describe, expect, it } from "vitest";
import { HeadTagSchema } from "./head.js";

const ok = (tag: unknown) => HeadTagSchema.safeParse(tag).success;
const script = { kind: "script", src: "https://cdn.example.com/count.js", defer: true };

describe("head tags", () => {
  it("allow an https script file with data attributes, a named meta tag and a preconnect hint", () => {
    expect(ok({ ...script, data: { "data-site": '{"token":"abc"}' } })).toBe(true);
    expect(ok({ kind: "meta", name: "counter-site", content: "abc" })).toBe(true);
    expect(ok({ kind: "link", rel: "preconnect", href: "https://cdn.example.com" })).toBe(true);
  });

  it("allow a plugin's own script file, and no other address on the site", () => {
    expect(ok({ ...script, src: "/api/public/plugins/counter/scripts/ask.js" })).toBe(true);
    expect(ok({ ...script, src: "/media/upload.js" })).toBe(false);
    expect(ok({ ...script, src: "//cdn.example.com/api/public/plugins/a/scripts/b.js" })).toBe(false);
    expect(ok({ ...script, src: "/api/public/plugins/counter/scripts/../ask.js" })).toBe(false);
  });

  it("refuse inline code, other schemes, event handlers and other attributes", () => {
    expect(ok({ ...script, src: "http://cdn.example.com/count.js" })).toBe(false);
    expect(ok({ ...script, src: "javascript:alert(1)" })).toBe(false);
    expect(ok({ ...script, src: "https://user@cdn.example.com/x.js" })).toBe(false);
    expect(ok({ ...script, src: 'https://cdn.example.com/x.js"onload="x' })).toBe(false);
    expect(ok({ ...script, text: "alert(1)" })).toBe(false);
    expect(ok({ ...script, data: { onload: "alert(1)" } })).toBe(false);
    expect(ok({ ...script, data: { "data-x": "a\nb" } })).toBe(false);
    expect(ok({ kind: "style", text: "body{}" })).toBe(false);
    expect(ok({ kind: "link", rel: "stylesheet", href: "https://cdn.example.com/a.css" })).toBe(false);
  });

  it("keep the platform's own meta names and http-equiv out", () => {
    expect(ok({ kind: "meta", name: "viewport", content: "width=100" })).toBe(false);
    expect(ok({ kind: "meta", name: "robots", content: "noindex" })).toBe(false);
    expect(ok({ kind: "meta", httpEquiv: "refresh", content: "0;url=https://x.example" })).toBe(false);
  });
});
