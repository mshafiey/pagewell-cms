/** Port for the bot check on sign-in and visitor forms. */
export type Captcha = {
  /** Public key for the form widget; undefined means no widget is shown. */
  siteKey?: string;
  /** True only when the provider says a person solved the widget on `hostname`. Never throws. */
  verify(input: CaptchaInput): Promise<boolean>;
};

export type CaptchaInput = { token: string; hostname: string; ip?: string };

/** Test fake: accepts one token on one host and records every check. */
export type FakeCaptcha = Captcha & { readonly calls: readonly CaptchaInput[] };

export function fakeCaptcha(
  options: { token?: string; hostname?: string; siteKey?: string } = {},
): FakeCaptcha {
  const { token = "pass", hostname = "admin.example.test", siteKey } = options;
  const calls: CaptchaInput[] = [];
  return {
    ...(siteKey !== undefined && { siteKey }),
    calls,
    async verify(input) {
      calls.push({ ...input });
      return input.token === token && input.hostname === hostname;
    },
  };
}
