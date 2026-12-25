/**
 * Connect steps per AI app, from each app's own help page (checked 2026-11-25, ADR 0105): Claude
 * support.claude.com 11175166, ChatGPT help.openai.com 12584461, Gemini support.google.com/gemini 17209137.
 * The apps change their menus often: keep the steps short and the date in `CHECKED_ON`. Same steps as
 * `docs/customer/mcp.md`: change both.
 */
export const CHECKED_ON = "25 Nov 2026";

export const AI_APPS = [
  {
    id: "claude",
    name: "Claude",
    open: "https://claude.ai",
    fit: "easy",
    chip: "Easiest",
    where: "Website or desktop app, every plan",
    note: null,
    steps: [
      "Customize → Connectors → + Add → Add custom connector",
      "Paste your site link, then Continue",
      "Change the name to this one, or any short name you like to say, then Add",
      "Sign in here and tap Allow",
    ],
    use: "In a chat, tap + → Connectors and switch your site on. When you ask, start with its name. The free plan allows one connector.",
  },
  {
    id: "chatgpt",
    name: "ChatGPT",
    open: "https://chatgpt.com",
    fit: "setup",
    chip: "Business plans",
    where: "Website on a computer, Business, Enterprise or Edu",
    note: {
      title: "Only on business plans",
      text: "ChatGPT lets an AI make drafts only on Business, Enterprise and Edu plans, and the plan's admin adds it. On Pro it can only read. OpenAI does not list Plus or Free.",
    },
    steps: [
      "Go to Plugins → + → Add custom MCP server",
      "Paste your site link as Server URL, sign-in: OAuth",
      "Tap Create as a plugin, then sign in here and tap Allow",
    ],
    use: "In each message, type @ and pick your site. Without it ChatGPT does not use your site.",
  },
  {
    id: "gemini",
    name: "Gemini",
    open: "https://gemini.google.com",
    fit: "limited",
    chip: "US only",
    where: "gemini.google.com on a computer, US only",
    note: {
      title: "Only in the US for now",
      text: "Google offers this only in the US, to people 18 or older with a personal Google account, History on, in English. If you do not see “Add a custom app”, use Claude for now.",
    },
    steps: [
      "Settings → Connected Apps → Add a custom app",
      "Paste your site link, then Next",
      "Sign in here and tap Allow",
    ],
    use: "In each message, type @ and pick your site. It then works in the Gemini phone app too.",
  },
] as const;

export type AiApp = (typeof AI_APPS)[number];

/** The first sentence to say once the AI is connected. */
export const FIRST_ASK = "Set up my business";

/** Sentences the owner can copy and say to their AI. */
export const ASKS = [
  { tag: "Write", text: "Write a post about something new at our place" },
  { tag: "Pages", text: "Make a page for our next event" },
  { tag: "Help", text: "What can you do on my site?" },
] as const;
