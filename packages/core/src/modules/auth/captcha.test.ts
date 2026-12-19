import { describe, expect, it } from "vitest";
import { fakeCaptcha } from "../../ports/captcha.js";
import { requireHuman } from "./captcha.js";

describe("requireHuman", () => {
  it("passes a token the captcha port accepts on the admin host", async () => {
    const captcha = fakeCaptcha({ token: "ok", hostname: "admin.example.test" });
    await expect(
      requireHuman(captcha, { token: "ok", hostname: "admin.example.test" }),
    ).resolves.toBeUndefined();
    expect(captcha.calls).toHaveLength(1);
  });

  it("refuses a wrong token or another host with a field error", async () => {
    const captcha = fakeCaptcha({ token: "ok", hostname: "admin.example.test" });
    for (const input of [
      { token: "bad", hostname: "admin.example.test" },
      { token: "ok", hostname: "other.example.test" },
    ]) {
      await expect(requireHuman(captcha, input)).rejects.toMatchObject({
        code: "validation",
        fields: { captchaToken: expect.any(Array) },
      });
    }
  });
});
