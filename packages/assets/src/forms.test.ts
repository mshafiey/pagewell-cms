import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { ASSETS_DIR } from "./index.js";

const FORMS_JS = readFileSync(join(ASSETS_DIR, "forms.js"), "utf8");

type Submit = (e: { preventDefault: () => void }) => void;
type Field = {
  value: string;
  name?: string;
  type?: string;
  checked?: boolean;
  getAttribute?: (name: string) => string | null;
};

/** A form with just what `forms.js` touches; `fields` by name, `labelled` are the `data-label` fields. */
function fakeForm(attrs: Record<string, string>, fields: Record<string, Field>, labelled: Field[] = []) {
  let submit: Submit | undefined;
  const msg = { textContent: "", hidden: true, dataset: {} as Record<string, string> };
  const button = { disabled: false };
  const form = {
    dataset: {} as Record<string, string>,
    reset: vi.fn(),
    getAttribute: (name: string) => attrs[name] ?? null,
    addEventListener: (_type: string, fn: Submit) => {
      submit = fn;
    },
    querySelector: (sel: string) => {
      if (sel === ".pb-msg") return msg;
      if (sel === ".pb-ts") return {};
      if (sel.startsWith(".hp ")) return fields.trap ?? null;
      if (sel.startsWith("button")) return button;
      if (sel.startsWith("textarea")) return fields.message ?? null;
      return fields[/name="([a-z]+)"/.exec(sel)?.[1] ?? ""] ?? null;
    },
    querySelectorAll: () => labelled,
  };
  return { form, msg, submit: () => submit };
}

/** Runs the script on one form; the bot check is solved at once with the token "tok". */
function run(form: object) {
  const fetch = vi.fn(async () => ({ ok: true }));
  const turnstile = {
    render: (_box: unknown, o: { callback: (v: string) => void }) => o.callback("tok"),
    reset() {},
  };
  const window = { turnstile };
  const head = { appendChild: (s: { onload: () => void }) => s.onload() };
  const document = { querySelectorAll: () => [form], createElement: () => ({}), head };
  new Function("document", "window", "fetch", FORMS_JS)(document, window, fetch);
  return fetch;
}

/** A plugin form input: its field key in data-field, its own name prefixed (as core draws it). */
const plugin = (key: string, over: Omit<Field, "getAttribute">): Field => ({
  ...over,
  name: `field-${key}`,
  getAttribute: (name: string) => (name === "data-field" ? key : null),
});
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
const field = (value: string): Field => ({ value });

describe("forms.js", () => {
  it.each(["contact", "request", "newsletter"])(
    "stops Send and says why when the site has no bot check key (%s)",
    (kind) => {
      const f = fakeForm({ "data-pw-form": kind, "data-site-key": "", "data-off": "Not set up yet" }, {});
      const fetch = run(f.form);
      const preventDefault = vi.fn();
      f.submit()?.({ preventDefault });
      expect(preventDefault).toHaveBeenCalled();
      expect(f.msg).toMatchObject({ hidden: false, textContent: "Not set up yet" });
      expect(fetch).not.toHaveBeenCalled();
    },
  );

  it("sends without a bot check on a local site", async () => {
    const f = fakeForm({ "data-pw-form": "newsletter", "data-no-check": "1", "data-thanks": "Thanks" }, {});
    const fetch = run(f.form);
    f.submit()?.({ preventDefault() {} });
    await flush();
    const [, init] = fetch.mock.calls[0] as unknown as [string, { body: string }];
    expect(JSON.parse(init.body)).toMatchObject({ captchaToken: "none" });
    expect(f.msg.textContent).toBe("Thanks");
  });

  it("posts a contact message as JSON with the bot check token", async () => {
    const fields = {
      name: field("Sam"),
      email: field("sam@example.test"),
      locale: field("en"),
      website: field(""),
      message: field(" Hello "),
    };
    const f = fakeForm(
      { "data-pw-form": "contact", "data-site-key": "key", "data-thanks": "Thanks" },
      fields,
    );
    const fetch = run(f.form);
    await flush();
    f.submit()?.({ preventDefault() {} });
    const [url, init] = fetch.mock.calls[0] as unknown as [string, { body: string }];
    expect(url).toBe("/api/public/contact");
    expect(JSON.parse(init.body)).toEqual({
      email: "sam@example.test",
      locale: "en",
      captchaToken: "tok",
      website: "",
      name: "Sam",
      message: "Hello",
    });
    await flush();
    expect(f.msg.textContent).toBe("Thanks");
  });

  it("sends a newsletter sign-up without name and message", async () => {
    const fields = { email: field("sam@example.test"), locale: field("fa"), website: field("") };
    const f = fakeForm({ "data-pw-form": "newsletter", "data-site-key": "key" }, fields);
    const fetch = run(f.form);
    await flush();
    f.submit()?.({ preventDefault() {} });
    const [url, init] = fetch.mock.calls[0] as unknown as [string, { body: string }];
    expect(url).toBe("/api/public/newsletter");
    expect(Object.keys(JSON.parse(init.body))).toEqual(["email", "locale", "captchaToken", "website"]);
  });

  it("joins a request's labelled fields into one message under its subject", async () => {
    const labelled: Field = { value: "Monday", getAttribute: () => "Day" };
    const skipped: Field = { value: "Tuesday", type: "radio", checked: false, getAttribute: () => "Day" };
    const fields = { name: field("Sam"), email: field("sam@example.test"), locale: field("en") };
    const attrs = { "data-pw-form": "request", "data-site-key": "key", "data-subject": "Booking" };
    const f = fakeForm(attrs, fields, [labelled, skipped]);
    const fetch = run(f.form);
    await flush();
    f.submit()?.({ preventDefault() {} });
    const [, init] = fetch.mock.calls[0] as unknown as [string, { body: string }];
    expect(JSON.parse(init.body).message).toBe("Booking\nDay: Monday");
  });

  it("sends a plugin form's fields to its own address: no empty input, a tick as true", async () => {
    const inputs: Field[] = [
      plugin("artwork", { value: "dawn" }),
      plugin("name", { value: " Sam " }),
      plugin("phone", { value: "" }),
      plugin("consent", { value: "true", type: "checkbox", checked: true }),
      plugin("news", { value: "true", type: "checkbox", checked: false }),
    ];
    const attrs = {
      "data-pw-form": "plugin",
      "data-site-key": "key",
      action: "/api/public/plugins/gallery/forms/enquiry",
    };
    const f = fakeForm(attrs, { website: field("") }, inputs);
    const fetch = run(f.form);
    await flush();
    f.submit()?.({ preventDefault() {} });
    const [url, init] = fetch.mock.calls[0] as unknown as [string, { body: string }];
    expect(url).toBe("/api/public/plugins/gallery/forms/enquiry");
    expect(JSON.parse(init.body)).toEqual({
      fields: { artwork: "dawn", name: "Sam", consent: true },
      captchaToken: "tok",
      website: "",
    });
  });

  it("never sends a plugin form to an address that is not a plugin form's", async () => {
    const attrs = { "data-pw-form": "plugin", "data-site-key": "key", action: "https://other.example/x" };
    const f = fakeForm({ ...attrs, "data-error": "Could not send" }, {}, []);
    const fetch = run(f.form);
    await flush();
    f.submit()?.({ preventDefault() {} });
    expect(fetch).not.toHaveBeenCalled();
    expect(f.msg.textContent).toBe("Could not send");
  });

  it("reads the trap field from its own box, never a plugin field of the same name", async () => {
    const attrs = {
      "data-pw-form": "plugin",
      "data-site-key": "key",
      action: "/api/public/plugins/p/forms/f",
    };
    const f = fakeForm(attrs, { trap: field("bot text") }, [
      plugin("website", { value: "https://shop.example" }),
    ]);
    const fetch = run(f.form);
    await flush();
    f.submit()?.({ preventDefault() {} });
    const [, init] = fetch.mock.calls[0] as unknown as [string, { body: string }];
    expect(JSON.parse(init.body).website).toBe("bot text");
  });

  describe("photos and the tick for no name", () => {
    const attrs = {
      "data-pw-form": "plugin",
      "data-site-key": "key",
      "data-error": "Could not send",
      action: "/api/public/plugins/p/forms/f",
    };
    /** A photo input that takes two photos of ten bytes. */
    const photos = (...sizes: number[]) =>
      ({
        files: sizes.map((n) => new File(["x".repeat(n)], "p.jpg")),
        dataset: { max: "2", maxBytes: "10" },
      }) as unknown as Field;

    it("sends photos beside the JSON, and lets the browser set the content type", async () => {
      const f = fakeForm(attrs, { photo: photos(3, 4) }, [plugin("what", { value: "News" })]);
      const fetch = run(f.form);
      await flush();
      f.submit()?.({ preventDefault() {} });
      const [, init] = fetch.mock.calls[0] as unknown as [string, { body: FormData; headers?: object }];
      expect(init.headers).toBeUndefined();
      expect(JSON.parse(String(init.body.get("payload"))).fields).toEqual({ what: "News" });
      expect(init.body.getAll("photo")).toHaveLength(2);
    });

    it.each([[[1, 1, 1]], [[11]]])("does not send too many or too large photos (%j)", async (sizes) => {
      const f = fakeForm(attrs, { photo: photos(...sizes) }, []);
      const fetch = run(f.form);
      await flush();
      f.submit()?.({ preventDefault() {} });
      expect(fetch).not.toHaveBeenCalled();
      expect(f.msg.textContent).toBe("Could not send");
    });
  });
});
