import { describe, expect, it } from "vitest";
import {
  SettingsRouteInputSchema,
  SettingsSchema,
  UpdateSettingsInputSchema,
  VerificationSchema,
} from "./settings.js";

const settings = {
  siteName: [{ locale: "fa", name: "سایت من" }],
  locales: ["fa", "en"],
  defaultLocale: "fa",
  featureFlags: { comments: false },
  plugins: { analytics: "on" },
};
const look = { accent: "#1f5f8b", base: "white", font: "modern", size: "md", corners: "soft" };

describe("SettingsSchema", () => {
  it("accepts valid settings with a Persian site name", () => {
    expect(SettingsSchema.safeParse(settings).success).toBe(true);
  });

  it("rejects a default locale outside the site locales", () => {
    expect(SettingsSchema.safeParse({ ...settings, locales: ["en"] }).success).toBe(false);
  });

  it("rejects a brand colour that could inject CSS", () => {
    const bad = { ...look, accent: "red;}body{display:none" };
    expect(SettingsSchema.safeParse({ ...settings, brand: { look } }).success).toBe(true);
    expect(SettingsSchema.safeParse({ ...settings, brand: { look: bad } }).success).toBe(false);
  });

  it("refuses an unknown key in an update", () => {
    expect(UpdateSettingsInputSchema.safeParse({ appInterest: ["shop"] }).success).toBe(false);
  });

  it("a settings update keeps only the keys sent (no defaults fill in other keys)", () => {
    expect(SettingsRouteInputSchema.parse({ locales: ["en"] })).toEqual({ locales: ["en"] });
  });

  it("the settings route cannot write plugin settings, the brand or the construction flag", () => {
    const writes = { pluginSettings: {}, brand: { look }, construction: true };
    for (const [key, value] of Object.entries(writes)) {
      expect(UpdateSettingsInputSchema.safeParse({ [key]: value }).success, key).toBe(true);
      expect(SettingsRouteInputSchema.safeParse({ [key]: value }).success, key).toBe(false);
    }
  });
});

describe("verification codes", () => {
  it("accepts real codes", () => {
    expect(VerificationSchema.safeParse({ google: "abcDEF123_-xyz", bing: "0123456789ABCDEF" }).success).toBe(
      true,
    );
    expect(VerificationSchema.safeParse({}).success).toBe(true);
  });

  it("rejects anything that could leave the meta tag", () => {
    for (const bad of ['a"><script>x</script>', "short", "has space 12345", "x".repeat(101)])
      expect(VerificationSchema.safeParse({ google: bad }).success, bad).toBe(false);
    expect(VerificationSchema.safeParse({ other: "abcdefgh12" }).success).toBe(false);
  });
});
