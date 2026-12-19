import { AppError } from "../../errors.js";
import type { Captcha, CaptchaInput } from "../../ports/captcha.js";

/**
 * The bot check before sign-in, links and recovery: the `captchaToken` from the form, checked by
 * the adapter's `Captcha` port on the admin host. A local "off" captcha passes every token.
 */
export async function requireHuman(captcha: Captcha, input: CaptchaInput): Promise<void> {
  if (!(await captcha.verify(input))) {
    throw new AppError("validation", "Please confirm that you are a person", {
      captchaToken: ["The check failed. Try again"],
    });
  }
}
