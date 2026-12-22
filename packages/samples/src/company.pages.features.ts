import type { SamplePage } from "@pagewell/core/sandbox";

// Orbita's Features page: proposal card, works-with strip, connect box, what it prepares, can / never,
// role chips, apps, under the hood.

export const card = (title: string, body: string) => ({ title, body });
export const AI = ["Claude", "ChatGPT", "Gemini", "MCP", "Cloudflare"].map((name) => ({ name }));
const TOOLS = [
  // Real tool names: the first two are shown to the AI as the block's example in the pages guide (#231).
  "create_draft_post",
  "create_draft_page",
  "request_upload",
  "propose_design",
  "shop.add_product_draft",
];
export const tools = (texts: string[]) => TOOLS.map((name, i) => ({ name, text: texts[i] }));

export const FEATURES_EN: SamplePage["t"]["en"]["blocks"] = [
  {
    type: "proposal",
    data: {
      kicker: "features",
      heading: "Everything your AI needs to help. Nothing it can break.",
      lede: "Orbita gives your own AI a clear menu of what your site can do, what your business is and how you speak. It prepares the work. You decide what goes live.",
      cta: { label: "Start free", href: "/en/contact/" },
      cta2: { label: "Talk to us", href: "/en/contact/" },
      note: "runs on your own Cloudflare · free plan",
      agent: "Claude · proposal #128",
      intro: "“Spring menu is out. I prepared these for you to check:”",
      items: [
        { title: "New post: “Our spring menu is here”", meta: "blog · 420 words · brand voice: warm" },
        { title: "Update page: Menu", meta: "page · 6 blocks changed" },
        { title: "New home banner + 3 photos", meta: "design proposal · photos via one-time link" },
      ],
      approve: "Approve all",
      reject: "Reject",
      log: "↳ every step is saved in the activity log",
    },
  },
  { type: "logos", data: { label: "works with the AI you already use", items: AI } },
  {
    type: "connect",
    data: {
      heading: "Connect Claude, ChatGPT or Gemini in one minute",
      body: "Copy your site's link into your AI app. It asks you to sign in, then sees only the tools your role allows. No new account, no extra AI bill from us.",
      tags: "Claude\nChatGPT\nGemini\nMCP",
      step1: "1 · copy your site link",
      url: "https://harbour-cafe.example/mcp",
      step2: "2 · your AI now sees",
      toolsTitle: "harbour-cafe.example · role: owner · apps: shop, events",
      items: tools([
        "write a post",
        "build a page from blocks",
        "one-time photo link",
        "suggest a design",
        "from the Shop app",
      ]),
    },
  },
  {
    type: "services",
    data: {
      heading: "From a short message to a finished draft",
      items: [
        card(
          "Business profile",
          "Who you are, what you sell, your hours and prices. Written once, used in every draft.",
        ),
        card("Brand voice", "Warm or formal, short or detailed, words you love and words you never use."),
        card("Posts and pages", "Blog posts in both languages, and pages built from your own blocks."),
        card(
          "Photos, safely",
          "The AI asks for a one-time upload link. Photos are checked and resized first.",
        ),
        card("Design proposals", "A new home page or a seasonal look, shown side by side with today's site."),
        card("Activity log", "Every draft, upload and decision, with who asked for it and when."),
      ],
    },
  },
  {
    type: "rules",
    data: {
      heading: "Clear limits, written into the platform",
      canTitle: "Your AI can",
      can: "Write posts and pages as drafts\nBuild pages from your blocks\nUpload photos with a one-time link\nSuggest a new design as a proposal\nRead your profile, voice and pages",
      neverTitle: "Your AI can never",
      never:
        "Publish anything\nDelete content\nChange settings, users or payments\nSee another customer's site\nDo more than your role allows",
    },
  },
  {
    type: "roles",
    data: {
      heading: "Every person gets their own menu",
      intro:
        "The AI acts as the person who connected it. A writer's AI can write posts. Only an owner's AI can suggest a new design.",
      items: [
        { name: "Owner", tools: "Posts\nPages\nPhotos\nDesign proposals\nShop drafts" },
        { name: "Editor", tools: "Posts\nPages\nPhotos\nShop drafts" },
        { name: "Writer", tools: "Posts\nPhotos" },
      ],
    },
  },
  {
    type: "apps",
    data: {
      heading: "Turn on an app, your AI learns it",
      items: [
        {
          icon: "shop",
          title: "Shop",
          body: "Products, prices and stock.",
          meta: "+3 tools",
          status: "ready",
        },
        {
          icon: "work",
          title: "Booking",
          body: "Tables, rooms or appointments.",
          meta: "+2 tools",
          status: "ready",
        },
        {
          icon: "news",
          title: "Newsletter",
          body: "Write the monthly email as a draft.",
          meta: "+2 tools",
          status: "ready",
        },
        {
          icon: "music",
          title: "Events",
          body: "Dates, tickets and reminders.",
          meta: "+2 tools",
          status: "ready",
        },
        {
          icon: "form",
          title: "Forms",
          body: "Read and sort new messages.",
          meta: "+1 tool",
          status: "ready",
        },
        {
          icon: "chat",
          title: "Telegram",
          body: "Talk to your AI from Telegram.",
          meta: "coming soon",
          status: "soon",
        },
      ],
    },
  },
  {
    type: "band",
    data: {
      heading: "Under the hood",
      items: [
        card(
          "Your own Cloudflare",
          "Runs on your account, on the free plan. Your data never sits on our servers.",
        ),
        card("One site per customer", "Nothing is shared between customers: not data, not AI access."),
        card("Fast everywhere", "Pages are built at the edge, close to your visitors."),
        card("Two languages", "English and Persian with a real right-to-left layout."),
      ],
    },
  },
  {
    type: "cta",
    data: {
      heading: "Ready to give your AI a real job?",
      body: "Start free on your own Cloudflare account, or let us set it up for you.",
      link: { label: "See prices", href: "/en/pricing/" },
    },
  },
];
