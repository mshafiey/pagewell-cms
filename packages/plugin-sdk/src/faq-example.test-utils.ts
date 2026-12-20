import { LocaleSchema, SlugSchema } from "@pagewell/schemas";
import { z } from "zod";
import { definePlugin, publishItem, saveItemDraft } from "./index.js";

// The example plugin of the README: a content type, a public route, an admin route, an MCP draft tool
// a page block, a theme and a weekly job.

const QuestionFields = z.strictObject({
  question: z.string().trim().min(1).max(200),
  answer: z.string().trim().min(1).max(2000),
});

/** A small whole theme: each route's template, the frame and its CSS (logical properties only). */
const PLAIN_THEME = {
  name: "Plain questions",
  files: {
    "layout.html": `<header class="top">{{>pw.logo}}</header><main id="main">{{>body}}</main>`,
    "page.html": `<article><h1>{{page.title}}</h1>{{#page.sections}}{{>section}}{{/page.sections}}</article>`,
    "post.html": `<article><h1>{{post.title}}</h1>{{post.bodyHtml}}</article>`,
    "category.html": `<h1>{{category.name}}</h1>`,
    "search.html": `{{>pw.search}}`,
    "not-found.html": `<h1>{{words.notFound}}</h1>`,
    "theme.css": ".top { padding-inline-start: 1rem; text-align: start; }",
  },
};

const DraftInput = z.strictObject({ locale: LocaleSchema, slug: SlugSchema, ...QuestionFields.shape });

export const faq = definePlugin({
  id: "faq",
  version: "1.0.0",
  requires: "^0.1.0",
  plan: "free",
  about: {
    name: "Questions and answers",
    what: "A list of common questions with their answers.",
    adds: "a questions list your AI can draft and you publish.",
    icon: "help",
  },
  permissions: [
    { permission: "faq:edit_draft", roles: ["owner", "admin", "editor", "ai_assistant"] },
    { permission: "faq:publish", roles: ["owner", "admin", "editor"] },
  ],
  setup(ctx) {
    const question = ctx.contentTypes.register({
      name: "question",
      label: "Questions",
      fields: QuestionFields,
      edit: "faq:edit_draft",
      publish: "faq:publish",
    });
    ctx.routes.public({
      path: "/questions",
      async handler({ query, read }) {
        const locale = LocaleSchema.safeParse(query.get("locale"));
        if (!locale.success) return null;
        const items = await read.items(question, locale.data);
        return { items: items.map(({ slug, data }) => ({ slug, ...data })) };
      },
    });
    ctx.routes.admin({
      method: "POST",
      path: "/questions/:id/publish",
      permission: "faq:publish",
      handler: ({ params, deps, actor }) => publishItem(deps, actor, question, params.id ?? ""),
    });
    ctx.mcp.tool({
      name: "create_question_draft",
      description: "Drafts a question with its answer. A person publishes it.",
      input: DraftInput,
      permission: "faq:edit_draft",
      handler: ({ locale, slug, ...data }, { deps, actor }) =>
        saveItemDraft(deps, actor, question, { locale, slug, data }),
    });
    // A section the page designer and the AI can add: `{ type: "faq-ask-us", data: { heading } }`.
    ctx.blocks.add({
      name: "ask-us",
      label: "Ask us",
      fields: z.strictObject({ heading: z.string().trim().min(1).max(120) }),
      template: `<section class="faq-ask-us"><h2>{{heading}}</h2></section>`,
      css: ".faq-ask-us { padding-block: 2rem; text-align: start; }",
    });
    // `POST /api/admin/plugins/faq/themes/plain` puts it in the site preview; Apply makes it live.
    ctx.themes.add({ name: "plain", theme: PLAIN_THEME });
    // Background work: the jobs runner calls it once a week while the plugin is on.
    ctx.jobs.add({
      name: "weekly-note",
      every: "week",
      run: async (deps) => {
        deps.log.info("faq: a week passed; look at the questions waiting for a person");
        return "noted";
      },
    });
    ctx.guides.add({
      id: "faq-writing",
      title: "Writing questions and answers",
      when: "Before you draft a question.",
      text: "Use the words a visitor would use. Answer in two or three short sentences.",
    });
  },
});
