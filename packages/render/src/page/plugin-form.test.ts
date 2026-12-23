import { describe, expect, it } from "vitest";
import { ctx } from "./fixtures.test-utils.js";
import { PLUGIN_FORM_INPUTS_MAX, type PluginFormView, pluginFormHtml } from "./plugin-form.js";
import { UI } from "./words.js";

const ACTION = "/api/public/plugins/studio/forms/enquiry";
const view: PluginFormView = {
  name: "enquiry",
  inputs: [
    { name: "email", label: "Email", kind: "email", required: true, maxLength: 99_999 },
    { name: "message", label: "Message", kind: "textarea" },
  ],
  button: "Send",
  thanks: "Thanks",
  error: "Error",
};

describe("pluginFormHtml", () => {
  it("draws each input of its kind with a bot check key, and caps a long maxLength", () => {
    const html = pluginFormHtml(view, ACTION, ctx("en", { captchaSiteKey: "key" })) ?? "";
    expect(html).toContain('data-site-key="key"');
    expect(html).toContain(
      '<input class="fld" type="email" name="email" data-field required maxlength="5000">',
    );
    expect(html).toContain('<textarea class="fld tall" name="message" data-field></textarea>');
    expect(html).toContain(`data-off="${UI.en.formOff}"`);
  });

  it("says in the page's language that the form is not set up, on a right-to-left page too", () => {
    const html = pluginFormHtml(view, ACTION, ctx("fa")) ?? "";
    expect(html).toContain(`data-off="${UI.fa.formOff}"`);
    expect(html).not.toContain("data-no-check");
  });

  it("draws nothing for a wrong input name, no inputs or too many", () => {
    const at = (inputs: PluginFormView["inputs"]) => pluginFormHtml({ ...view, inputs }, ACTION, ctx("en"));
    expect(at([{ name: 'x" onfocus="y', label: "X", kind: "text" }])).toBeNull();
    expect(at([])).toBeNull();
    const many = Array.from({ length: PLUGIN_FORM_INPUTS_MAX + 1 }, (_, i) => ({
      name: `f${i}`,
      label: "F",
      kind: "text" as const,
    }));
    expect(at(many)).toBeNull();
  });

  it("leaves out a hidden value with a wrong name", () => {
    const html = pluginFormHtml({ ...view, hidden: { slug: "dawn", "a b": "x" } }, ACTION, ctx("en")) ?? "";
    expect(html).toContain('name="slug" value="dawn"');
    expect(html).not.toContain('name="a b"');
  });
});
