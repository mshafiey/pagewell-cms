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
      '<input class="fld" type="email" name="field-email" data-field="email" required maxlength="5000">',
    );
    expect(html).toContain(
      '<textarea class="fld tall" name="field-message" data-field="message"></textarea>',
    );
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

  it("draws the photos, and the person's inputs behind one tick", () => {
    const shown = {
      ...view,
      photos: { label: "Photos", hint: "Up to 3", max: 3, maxBytes: 1000 },
      anonymous: { label: "Without my name", inputs: ["email"] },
    };
    const html = pluginFormHtml(shown, ACTION, ctx("en")) ?? "";
    expect(html).toContain('data-max="3" data-max-bytes="1000" multiple>');
    expect(html).toMatch(/pb-anon.*Without my name.*<div class="pb-who">.*data-field="email".*<\/div>/);
    expect(html.match(/data-field="email"/g)).toHaveLength(1);
    const unasked = { ...shown, inputs: view.inputs.filter((i) => i.name !== "email") };
    expect(pluginFormHtml(unasked, ACTION, ctx("en"))).not.toContain("pb-anon");
  });

  it("draws nothing for a hidden value with a wrong name", () => {
    expect(pluginFormHtml({ ...view, hidden: { slug: "dawn", "a b": "x" } }, ACTION, ctx("en"))).toBeNull();
    const html = pluginFormHtml({ ...view, hidden: { slug: "dawn" } }, ACTION, ctx("en")) ?? "";
    expect(html).toContain('name="field-slug" value="dawn" data-field="slug"');
  });

  it.each(["website", "reset", "submit", "action", "elements", "querySelector"])(
    "names the input of the field %s apart, so it never stands for the trap or a member of the form",
    (key) => {
      const shown = {
        ...view,
        inputs: [{ name: key, label: "X", kind: "text" as const }],
        hidden: { [key]: "x" },
      };
      const html = pluginFormHtml(shown, ACTION, ctx("en")) ?? "";
      expect(html).toContain(`name="field-${key}" data-field="${key}"`);
      expect(html).not.toContain(` name="${key}" data-field`);
      expect(html.match(/name="website"/g) ?? []).toHaveLength(1); // the trap only
    },
  );
});
