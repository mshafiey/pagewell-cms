import { describe, expect, it } from "vitest";
import {
  ChangePasswordInputSchema,
  ExternalLoginRequestSchema,
  LoginInputSchema,
  NewPasswordSchema,
  PasskeyLoginInputSchema,
  RecoveryResetInputSchema,
  SetPasswordInputSchema,
  SetupInputSchema,
  TotpCodeInputSchema,
  TotpLoginInputSchema,
  TwoFactorTicketInputSchema,
} from "./auth.js";

const ID = "01JC8X2ZQ3V5W7Y9A1B3C5D7E9";
const TICKET = "a.b";
const TOKEN = "A".repeat(43);
const GOOD_PASSWORD = "a long and good password";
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

  it("setup needs the link token, a username, a name and a password, but no email", () => {
    const setup = { token: TOKEN, username: "Owner", displayName: "Owner", password: GOOD_PASSWORD };
    expect(SetupInputSchema.parse(setup).username).toBe("owner");
    expect(SetupInputSchema.safeParse({ ...setup, email: "o@site.test" }).success).toBe(true);
    expect(SetupInputSchema.safeParse({ ...setup, token: undefined }).success).toBe(false);
    expect(SetupInputSchema.safeParse({ ...setup, username: "a@b.c" }).success).toBe(false);
  });

  it("a recovery reset takes a code with or without dashes and a new password", () => {
    const reset = { login: "owner", code: "abcd-efgh-ijkl-mnop", password: GOOD_PASSWORD, captchaToken: "t" };
    expect(RecoveryResetInputSchema.safeParse(reset).success).toBe(true);
    expect(RecoveryResetInputSchema.safeParse({ ...reset, code: "ABCDEFGHIJKLMNOP" }).success).toBe(true);
    expect(RecoveryResetInputSchema.safeParse({ ...reset, code: "123456" }).success).toBe(false);
    expect(RecoveryResetInputSchema.safeParse({ ...reset, password: "short" }).success).toBe(false);
  });

  it("an external login request needs a provider, a subject, a time and a hex signature", () => {
    const request = {
      provider: "chat",
      subject: "12345",
      issuedAt: "2026-01-01T00:00:00.000Z",
      signature: "a".repeat(64),
    };
    expect(ExternalLoginRequestSchema.safeParse(request).success).toBe(true);
    expect(ExternalLoginRequestSchema.safeParse({ ...request, provider: "Chat" }).success).toBe(false);
    expect(ExternalLoginRequestSchema.safeParse({ ...request, subject: "a b" }).success).toBe(false);
    expect(ExternalLoginRequestSchema.safeParse({ ...request, signature: "xyz" }).success).toBe(false);
  });

  it("new passwords: 12 to 256 characters, not a common one (Persian ok)", () => {
    expect(NewPasswordSchema.safeParse("رمز عبور خیلی خوب").success).toBe(true);
    expect(NewPasswordSchema.safeParse("x".repeat(256)).success).toBe(true);
    for (const bad of ["short-pass1", "x".repeat(257), "Password1234", "QWERTYUIOPAS"]) {
      expect(NewPasswordSchema.safeParse(bad).success).toBe(false);
    }
  });

  it("login takes a username or an email, lowercased, and any old password up to 256 chars", () => {
    expect(LoginInputSchema.parse({ login: "A@Site.test", password: "old", captchaToken: "t" }).login).toBe(
      "a@site.test",
    );
    expect(LoginInputSchema.parse({ login: " Owner ", password: "old", captchaToken: "t" }).login).toBe(
      "owner",
    );
    const long = { login: "owner", password: "x".repeat(257), captchaToken: "t" };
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
