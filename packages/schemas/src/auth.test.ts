import { describe, expect, it } from "vitest";
import {
  ChangePasswordInputSchema,
  LoginInputSchema,
  NewPasswordSchema,
  PasskeyLoginInputSchema,
  SetPasswordInputSchema,
  SetupInputSchema,
  TotpCodeInputSchema,
  TotpLoginInputSchema,
  TwoFactorTicketInputSchema,
} from "./auth.js";

const ID = "01JC8X2ZQ3V5W7Y9A1B3C5D7E9";
const TICKET = "a.b";
const login = (over: Record<string, unknown> = {}) => ({
  challengeId: ID,
  ticket: TICKET,
  response: {
    id: "abc",
    rawId: "abc",
    type: "public-key",
    clientExtensionResults: {},
    response: { clientDataJSON: "eyJ0", authenticatorData: "AAAA", signature: "MEUC" },
    ...over,
  },
});

describe("auth schemas", () => {
  it("accepts TOTP and backup codes, trims, refuses others", () => {
    expect(TotpCodeInputSchema.parse({ code: " 123456 " }).code).toBe("123456");
    expect(TotpCodeInputSchema.safeParse({ code: "abcd-efgh-ijkl-mnop" }).success).toBe(true);
    for (const code of ["12345", "1234567", "۱۲۳۴۵۶", "abcd efgh ijkl mnop"]) {
      expect(TotpCodeInputSchema.safeParse({ code }).success).toBe(false);
    }
  });

  it("second-factor logins always need the 2FA ticket", () => {
    expect(TotpLoginInputSchema.safeParse({ code: "123456" }).success).toBe(false);
    expect(TotpLoginInputSchema.safeParse({ code: "123456", ticket: TICKET }).success).toBe(true);
    expect(TwoFactorTicketInputSchema.safeParse({}).success).toBe(false);
    expect(TwoFactorTicketInputSchema.safeParse({ ticket: TICKET }).success).toBe(true);
    expect(PasskeyLoginInputSchema.safeParse(login({})).success).toBe(true);
    const { ticket: _, ...noTicket } = login();
    expect(PasskeyLoginInputSchema.safeParse(noTicket).success).toBe(false);
  });

  it("setup needs only a captcha token (the owner email is config)", () => {
    expect(SetupInputSchema.safeParse({ captchaToken: "t" }).success).toBe(true);
    expect(SetupInputSchema.safeParse({}).success).toBe(false);
  });

  it("new passwords: 12 to 256 characters, not a common one (Persian ok)", () => {
    expect(NewPasswordSchema.safeParse("رمز عبور خیلی خوب").success).toBe(true);
    expect(NewPasswordSchema.safeParse("x".repeat(256)).success).toBe(true);
    for (const bad of ["short-pass1", "x".repeat(257), "Password1234", "QWERTYUIOPAS"]) {
      expect(NewPasswordSchema.safeParse(bad).success).toBe(false);
    }
  });

  it("login accepts any old password up to 256 chars and lowercases the email", () => {
    const parsed = LoginInputSchema.parse({ email: "A@Site.test", password: "old", captchaToken: "t" });
    expect(parsed.email).toBe("a@site.test");
    const long = { email: "a@site.test", password: "x".repeat(257), captchaToken: "t" };
    expect(LoginInputSchema.safeParse(long).success).toBe(false);
  });

  it("set and change password apply the new-password rules", () => {
    const token = "A".repeat(43);
    expect(SetPasswordInputSchema.safeParse({ token, password: "password1234" }).success).toBe(false);
    expect(SetPasswordInputSchema.safeParse({ token: "a b", password: "a good long one" }).success).toBe(
      false,
    );
    const change = { currentPassword: "old", newPassword: "a good long one" };
    expect(ChangePasswordInputSchema.safeParse(change).success).toBe(true);
  });

  it("accepts a passkey login response and drops unknown keys", () => {
    const parsed = PasskeyLoginInputSchema.parse(login({ extra: "x" }));
    expect(parsed.response).not.toHaveProperty("extra");
  });

  it("refuses a non-base64url field or a wrong type", () => {
    expect(PasskeyLoginInputSchema.safeParse(login({ id: "a+b/" })).success).toBe(false);
    expect(PasskeyLoginInputSchema.safeParse(login({ type: "password" })).success).toBe(false);
  });
});
