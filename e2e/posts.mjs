// What the tests of the post editor share.

export const text = (words, ...marks) => ({ type: "text", text: words, ...(marks.length > 0 && { marks }) });
export const p = (...content) => ({ type: "paragraph", content });

/** Makes, opens and reads posts of the site `env`. */
export function postHelpers(env) {
  async function makePost(slug, content) {
    const translations = [{ locale: "en", title: `Post ${slug}`, slug, body: { type: "doc", content } }];
    return env.api("POST", "posts", { translations });
  }

  async function open(id) {
    await env.page.goto(`${env.origin}/admin/posts/${id}`);
    const area = env.page.getByRole("textbox", { name: "Text", exact: true }).first();
    await area.waitFor();
    return area;
  }

  const saved = async (id) => (await env.api("GET", `posts/${id}`)).translations[0].body.content;

  async function save() {
    await env.page.getByRole("button", { name: "Save", exact: true }).click();
    await env.page.getByText("Saved.", { exact: true }).waitFor();
  }

  return { makePost, open, saved, save };
}
