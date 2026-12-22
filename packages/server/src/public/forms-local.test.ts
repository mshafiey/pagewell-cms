import { createPage } from "@pagewell/core";
import type { CoreConfig } from "@pagewell/core/ports";
import { describe, expect, it } from "vitest";
import { testSite } from "./public.test-utils.js";

/** The contact form of a site in this mode, with or without a captcha key. */
async function formOf(env: CoreConfig["env"], siteKey?: string) {
  const site = await testSite(["en"]);
  Object.assign(site.platform.config, { env });
  if (siteKey) Object.assign(site.platform.captcha, { siteKey });
  const { deps, owner } = site;
  const blocks = [{ id: deps.ids.newId(), type: "contact", data: { heading: "Write" } }];
  const translations = [{ locale: "en" as const, title: "Contact", slug: "contact", blocks }];
  await createPage(deps, owner, { translations }, { publish: true });
  const html = await (await site.call("GET", "/en/contact/")).text();
  return /<form[^>]*data-pw-form="contact"[^>]*>/.exec(html)?.[0] ?? "";
}

describe("the visitor forms without a captcha key", () => {
  it("send with no bot check on a local site only", async () => {
    expect(await formOf("local")).toContain('data-no-check="1"');
    for (const env of ["production", "test"] as const) {
      const form = await formOf(env);
      expect(form).toContain('data-site-key=""');
      expect(form).not.toContain("data-no-check");
    }
  });

  it("use the captcha also on a local site that has a key", async () => {
    const form = await formOf("local", "site-key");
    expect(form).toContain('data-site-key="site-key"');
    expect(form).not.toContain("data-no-check");
  });
});
