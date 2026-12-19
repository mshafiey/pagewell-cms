import type { Look } from "@pagewell/schemas";
import { describe, expect, it } from "vitest";
import { brandCss, brandData } from "./brand.js";

const look: Look = { accent: "#c2410c", base: "white", font: "classic", size: "md", corners: "round" };

describe("brand", () => {
  it("gives the colours, fonts and logo as data", () => {
    const brand = brandData(look, "en", { url: "/media/logo.png", width: 40, height: 40 });
    expect(brand.colours.accent).toBe("#c2410c");
    expect(brand.fonts).toEqual({ heading: "Playfair Display", body: "Source Serif 4" });
    expect(brand.logo).toEqual({ url: "/media/logo.png", alt: "", width: 40, height: 40 });
    expect(brand.mode).toBe("light");
  });

  it("has no logo when the site has none", () => {
    expect(brandData(look, "en", undefined)).not.toHaveProperty("logo");
  });

  it("writes the CSS variables and the self-hosted fonts of each language", () => {
    const en = brandCss(look, "en");
    expect(en).toContain("--brand-accent:#c2410c");
    expect(en).toContain("--brand-radius:18px");
    expect(en).toContain("url(/fonts/playfair-display.woff2)");
    expect(brandCss(look, "fa")).toContain("--brand-font-body:'Noto Naskh Arabic'");
    expect(en).not.toMatch(/https?:|</);
  });

  it("follows a colour change with no new theme", () => {
    expect(brandCss({ ...look, accent: "#0f766e" }, "en")).toContain("--brand-accent:#0f766e");
  });
});
