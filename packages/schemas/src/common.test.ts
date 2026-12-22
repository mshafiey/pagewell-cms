import { describe, expect, it } from "vitest";
import {
  HrefSchema,
  hasMarkup,
  IdSchema,
  LocaleSchema,
  PathSchema,
  plainMultiline,
  plainText,
  requiredText,
  SlugSchema,
} from "./common.js";
import { PaginationQuerySchema } from "./pagination.js";

describe("SlugSchema", () => {
  it("names a half-space, which nobody sees, as the problem", () => {
    const messageOf = (slug: string) => SlugSchema.safeParse(slug).error?.issues[0]?.message;
    expect(messageOf("می\u200cخوانم")).toContain("half-space (ZWNJ, U+200C)");
    expect(messageOf("Hello world")).toContain("small letters");
  });

  it.each(["hello-world", "post-2026", "سلام-دنیا"])("accepts %s", (slug) => {
    expect(SlugSchema.safeParse(slug).success).toBe(true);
  });

  it.each(["", "Hello", "hello world", "-start", "end-", "double--hyphen", "a/b", "x".repeat(101)])(
    "rejects %j",
    (slug) => {
      expect(SlugSchema.safeParse(slug).success).toBe(false);
    },
  );
});

describe("LocaleSchema and IdSchema", () => {
  it("accepts the listed locales only", () => {
    expect(LocaleSchema.safeParse("fa").success).toBe(true);
    expect(LocaleSchema.safeParse("xx").success).toBe(false);
  });

  it("accepts a ULID and rejects other strings", () => {
    expect(IdSchema.safeParse("01JC8X2ZQ3V5W7Y9A1B3C5D7E9").success).toBe(true);
    expect(IdSchema.safeParse("01jc8x2zq3v5w7y9a1b3c5d7e9").success).toBe(false);
    expect(IdSchema.safeParse("01JC8X2ZQ3V5W7Y9A1B3C5D7EU").success).toBe(false);
  });
});

describe("PathSchema and HrefSchema", () => {
  it.each(["/", "/fa/about", "/blog?page=2#top"])("accepts path %s", (path) => {
    expect(PathSchema.safeParse(path).success).toBe(true);
  });

  it.each(["about", "//evil.com", "/a b", "/\\evil.com", "/‮gpj"])("rejects path %j", (path) => {
    expect(PathSchema.safeParse(path).success).toBe(false);
  });

  it("accepts https links and phone numbers", () => {
    expect(HrefSchema.safeParse("https://example.com/x").success).toBe(true);
    expect(HrefSchema.safeParse("tel:+4930123456").success).toBe(true);
  });

  it.each([
    "javascript:alert(1)",
    "data:text/html,<script>",
    "tel:12;ext=<b>",
    "ftp://example.com",
    "https://",
    "https://bank.com@evil.com/",
  ])("rejects unsafe href %j", (href) => {
    expect(HrefSchema.safeParse(href).success).toBe(false);
  });
});

describe("pagination", () => {
  it("defaults the limit and coerces query strings", () => {
    expect(PaginationQuerySchema.parse({})).toEqual({ limit: 20 });
    expect(PaginationQuerySchema.parse({ limit: "50" }).limit).toBe(50);
  });

  it("rejects a limit above 50", () => {
    expect(PaginationQuerySchema.safeParse({ limit: 51 }).success).toBe(false);
  });
});

describe("requiredText", () => {
  const title = requiredText(50);

  it("keeps the Persian ZWNJ", () => {
    expect(title.parse("  نیم‌فاصله  ")).toBe("نیم‌فاصله");
  });

  it.each(["", "   ", "a\u0000b", "invoice‮gpj.exe", "x".repeat(51)])("rejects %j", (s) => {
    expect(title.safeParse(s).success).toBe(false);
  });
});

describe("plainText", () => {
  it("keeps plain text, also a lone less-than sign", () => {
    expect(plainText(50).parse("  Is 2 < 3?  ")).toBe("Is 2 < 3?");
  });

  it("refuses tags, end tags, comments and declarations", () => {
    for (const s of ["<script>alert(1)</script>", "a</b>", "<!-- x -->", "<?xml?>", "<IMG src=x>"]) {
      expect(hasMarkup(s)).toBe(true);
      expect(plainText(50).safeParse(s).success).toBe(false);
    }
  });

  it("refuses empty text", () => {
    expect(plainText(50).safeParse("   ").success).toBe(false);
  });
});

describe("plainMultiline", () => {
  it("keeps line breaks and plain text, and may be empty", () => {
    expect(plainMultiline(50).parse(" one\ntwo < three ")).toBe("one\ntwo < three");
    expect(plainMultiline(50).parse("")).toBe("");
  });

  it("refuses markup, carriage returns and bidi overrides", () => {
    for (const s of ["<b>x</b>", "a\rb", "a\u202Eb"])
      expect(plainMultiline(50).safeParse(s).success).toBe(false);
  });
});
