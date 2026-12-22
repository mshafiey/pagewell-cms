import { type Locale, LocaleSchema, plainText, SlugSchema } from "@pagewell/schemas";
import { z } from "zod";
import {
  definePlugin,
  listFormEntries,
  publishItem,
  purgeFormEntries,
  readPluginSettings,
  saveItemDraft,
  screenFields,
} from "./index.js";

// The example plugin of the README: a content type with public pages, a public route, admin routes, an MCP draft tool,
// a schema screen, sandbox samples, a page block, a theme, settings, a weekly job and a visitor form whose entries go to the plugin's own table.

const QuestionFields = z.strictObject({
  question: z.string().trim().min(1).max(200),
  answer: z.string().trim().min(1).max(2000),
  topic: z.enum(["Opening hours", "Delivery", "Other"]).optional(),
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

/** A visitor's question: plain text only. */
const AskFields = z.strictObject({ question: plainText(300) });

const ASKED_TABLE = `CREATE TABLE faq_asked (id TEXT PRIMARY KEY, data TEXT NOT NULL,
  ip_hash TEXT NOT NULL, created_at TEXT NOT NULL);
--> statement-breakpoint
CREATE INDEX faq_asked_sender ON faq_asked (ip_hash, created_at);`;

/** The owner's settings: every field has a default. Plain data only, never a secret. */
const FaqSettings = z.strictObject({
  keepAskedDays: z.number().int().min(30).max(365).default(90),
  askFormOn: z.boolean().default(true),
});

/** The list page's title in every language Pagewell supports. */
const LIST_TITLES: Record<Locale, string> = { en: "Questions", fa: "پرسش‌ها", de: "Fragen" };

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
  migrations: [{ id: "0001_asked", sql: ASKED_TABLE }],
  // Owners and admins change it at `/apps/faq/settings`; the AI cannot.
  settings: FaqSettings,
  settingsFields: screenFields(FaqSettings, {
    keepAskedDays: "Keep visitors' questions (days)",
    askFormOn: "Visitors can ask questions",
  }),
  setup(ctx) {
    const question = ctx.contentTypes.register({
      name: "question",
      label: "Questions",
      fields: QuestionFields,
      edit: "faq:edit_draft",
      publish: "faq:publish",
      // Each published question gets a page at `/<locale>/questions/<slug>/`, and the list at `/<locale>/questions/`.
      page: {
        base: "questions",
        // Only what visitors may see; every value is escaped when the theme draws it.
        view: ({ item }) => ({
          title: item.data.question,
          description: item.data.answer.slice(0, 160),
          data: { question: item.data.question, answer: item.data.answer, topic: item.data.topic },
        }),
        template: `<article class="faq-question"><h1>{{item.question}}</h1><p>{{item.answer}}</p></article>`,
        css: ".faq-question { padding-block: 2rem; text-align: start; }",
        list: {
          title: (locale) => LIST_TITLES[locale],
          card: (item) => ({ question: item.data.question }),
          template: `<h1>{{list.title}}</h1><ul>{{#items}}<li><a href="{{url}}">{{question}}</a></li>{{/items}}</ul>{{>pw.pager}}`,
          perPage: 20,
        },
        sitemap: true,
        search: (data) => ({ title: data.question, text: data.answer }),
      },
    });
    // The admin panel draws a list and an edit form for it at `/apps/faq/questions`.
    ctx.screens.add({
      name: "questions",
      label: "Questions",
      type: question,
      fields: screenFields(QuestionFields),
    });
    // The sandbox shows these, published, with the sample site while the plugin is on.
    ctx.samples.add(question, [
      {
        en: {
          slug: "opening-hours",
          data: { question: "When are you open?", answer: "Every day from nine to six." },
        },
        fa: { slug: "saat-kari", data: { question: "چه ساعتی باز هستید؟", answer: "هر روز از نه تا شش." } },
        de: {
          slug: "oeffnungszeiten",
          data: { question: "Wann haben Sie geöffnet?", answer: "Jeden Tag von neun bis sechs." },
        },
      },
    ]);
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
    // Visitors send `{ fields: { question }, captchaToken }` to `/api/public/plugins/faq/forms/ask`:
    // a 404 while the owner's `askFormOn` is off, and at most 3 questions per sender an hour.
    const asked = ctx.forms.public({
      ...{ name: "ask", fields: AskFields, table: "faq_asked", maxBytes: 2048 },
      ...{ enabledBy: "askFormOn", perHour: 3 },
    });
    ctx.routes.admin({
      method: "GET",
      path: "/asked",
      permission: "faq:publish",
      handler: async ({ deps }) => ({ items: await listFormEntries(deps, asked) }),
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
      description: "A heading that invites visitors to send a question.",
      fields: z.strictObject({ heading: z.string().trim().min(1).max(120) }),
      sample: { heading: "Ask us anything" },
      template: `<section class="faq-ask-us"><h2>{{heading}}</h2></section>`,
      css: ".faq-ask-us { padding-block: 2rem; text-align: start; }",
    });
    // `POST /api/admin/plugins/faq/themes/plain` puts it in the site preview; Apply makes it live.
    ctx.themes.add({ name: "plain", theme: PLAIN_THEME, description: "Plain, quiet pages with large text." });
    // Background work: once a week, visitors' questions older than the owner's setting are removed.
    ctx.jobs.add({
      name: "forget-old-questions",
      every: "week",
      run: async (deps) =>
        purgeFormEntries(deps, asked, (await readPluginSettings(deps, "faq", FaqSettings)).keepAskedDays),
    });
    ctx.guides.add({
      id: "faq-writing",
      title: "Writing questions and answers",
      when: "Before you draft a question.",
      text: "Use the words a visitor would use. Answer in two or three short sentences.",
    });
  },
});
