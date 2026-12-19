import { z } from "zod";
import { IdSchema, requiredText } from "./common.js";
import { COMMON_PASSWORDS } from "./internal/common-passwords.js";
import { EmailSchema } from "./user.js";

// Admin sign-in input: password, one-time email link, TOTP and passkeys.

const b64url = (max: number) =>
  z
    .string()
    .min(1)
    .max(max)
    .regex(/^[A-Za-z0-9_-]+$/, "Invalid encoding");

/** Response of the captcha widget on the sign-in page; the adapter's captcha port checks it. */
const CaptchaTokenSchema = z.string().min(1).max(2048);
/** A password typed to sign in: only the size is checked, so passwords set under older rules still work. */
const PasswordInputSchema = z.string().min(1).max(256);
/** One-time link token from an email: 32 random bytes, base64url. */
const LinkTokenSchema = b64url(64);
/** Signed "password or link passed, now the second factor" ticket. */
const TicketSchema = z
  .string()
  .min(1)
  .max(512)
  .regex(/^[A-Za-z0-9_.-]+$/, "Invalid ticket");

/** A new password: 12 to 256 characters, not a common one. "Not the email" is checked in core. */
export const NewPasswordSchema = z
  .string()
  .min(12, "Use at least 12 characters")
  .max(256)
  .refine((p) => !COMMON_PASSWORDS.has(p.toLowerCase()), "This password is too common");

export const LoginInputSchema = z.object({
  email: EmailSchema,
  password: PasswordInputSchema,
  captchaToken: CaptchaTokenSchema,
});
export type LoginInput = z.infer<typeof LoginInputSchema>;

/** "Email me a sign-in link" and "Forgot password?": the answer never says whether the email is known. */
export const EmailRequestInputSchema = z.object({ email: EmailSchema, captchaToken: CaptchaTokenSchema });
export type EmailRequestInput = z.infer<typeof EmailRequestInputSchema>;

/** First owner: the email comes from the server config, never from the request. */
export const SetupInputSchema = z.object({ captchaToken: CaptchaTokenSchema });
export type SetupInput = z.infer<typeof SetupInputSchema>;

export const LinkTokenInputSchema = z.object({ token: LinkTokenSchema });
export type LinkTokenInput = z.infer<typeof LinkTokenInputSchema>;

/** Invite, first-owner and reset links: use the link once and set the password in the same request. */
export const SetPasswordInputSchema = z.object({ token: LinkTokenSchema, password: NewPasswordSchema });
export type SetPasswordInput = z.infer<typeof SetPasswordInputSchema>;

export const ChangePasswordInputSchema = z.object({
  currentPassword: PasswordInputSchema,
  newPassword: NewPasswordSchema,
});
export type ChangePasswordInput = z.infer<typeof ChangePasswordInputSchema>;

/**
 * "My account → remove a sign-in method". `password` is required by the API when the person has
 * one; people who sign in only by email link have none, their fresh session is the proof.
 */
export const RemoveTotpInputSchema = z.object({ password: PasswordInputSchema.optional() });
export type RemoveTotpInput = z.infer<typeof RemoveTotpInputSchema>;
export const RemovePasskeyInputSchema = RemoveTotpInputSchema.extend({ id: b64url(1024) });
export type RemovePasskeyInput = z.infer<typeof RemovePasskeyInputSchema>;

/** Passkey login options: the ticket from password or link login (2FA). */
export const TwoFactorTicketInputSchema = z.object({ ticket: TicketSchema });

export type SecondFactor = "totp" | "passkey";
/** Answer of every login endpoint: signed in (cookie set), or the second factor is needed. */
export type LoginResult =
  { status: "signed_in"; userId: string } | { status: "two_factor"; ticket: string; methods: SecondFactor[] };

/** A 6-digit TOTP code or a backup code (`ABCD-EFGH-IJKL-MNOP`, dashes and case optional). */
export const TotpCodeInputSchema = z.object({
  code: z
    .string()
    .trim()
    .regex(/^(\d{6}|[A-Za-z2-7-]{16,19})$/, "Invalid code"),
});
export type TotpCodeInput = z.infer<typeof TotpCodeInputSchema>;

/** TOTP login: the code and the 2FA ticket from password or link login. */
export const TotpLoginInputSchema = TotpCodeInputSchema.extend({ ticket: TicketSchema });
export type TotpLoginInput = z.infer<typeof TotpLoginInputSchema>;

const TransportSchema = z.enum(["ble", "cable", "hybrid", "internal", "nfc", "smart-card", "usb"]);

// Browser `PublicKeyCredential.toJSON()` shapes. Unknown keys are dropped; sizes are capped.
const credentialBase = {
  id: b64url(1024),
  rawId: b64url(1024),
  type: z.literal("public-key"),
  authenticatorAttachment: z.enum(["platform", "cross-platform"]).optional(),
  clientExtensionResults: z.object({ credProps: z.object({ rk: z.boolean().optional() }).optional() }),
};

export const PasskeyRegisterInputSchema = z.object({
  challengeId: IdSchema,
  name: requiredText(60),
  response: z.object({
    ...credentialBase,
    response: z.object({
      clientDataJSON: b64url(4096),
      attestationObject: b64url(16384),
      transports: z.array(TransportSchema).max(8).optional(),
    }),
  }),
});
export type PasskeyRegisterInput = z.infer<typeof PasskeyRegisterInputSchema>;

export const PasskeyLoginInputSchema = z.object({
  challengeId: IdSchema,
  ticket: TicketSchema,
  response: z.object({
    ...credentialBase,
    response: z.object({
      clientDataJSON: b64url(4096),
      authenticatorData: b64url(4096),
      signature: b64url(1024),
      userHandle: b64url(256).optional(),
    }),
  }),
});
export type PasskeyLoginInput = z.infer<typeof PasskeyLoginInputSchema>;
