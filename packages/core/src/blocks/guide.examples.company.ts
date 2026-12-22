import type { SampleBlock } from "../modules/sandbox/sample.js";

// Examples for the AI's "pages" guide (guide.build.ts): blocks as a company site uses them.
// Made-up content, short on purpose; `guide.test.ts` checks each one against its schema.

export const COMPANY_EXAMPLES = {
  services: {
    type: "services",
    data: {
      heading: "An assistant that knows your business",
      items: [
        {
          icon: "work",
          title: "Bring your own AI",
          body: "Connect Claude, ChatGPT or Gemini in one step. Your AI account, your choice.",
        },
        {
          icon: "news",
          title: "Learns your business and voice",
          body: "A business profile and a brand voice, so every draft sounds like you.",
        },
      ],
    },
  },
  "photo-quote": {
    type: "photo-quote",
    data: {
      mediaId: "0000000000PH00000000000006",
      quote:
        "I tell Claude what changed in the shop. Ten minutes later the post, the menu page and a new banner are waiting for me. I just press Approve.",
      author: "Lena Fischer",
      role: "Owner, Harbour Café",
    },
  },
  proposal: {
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
      ],
      approve: "Approve all",
      reject: "Reject",
      log: "↳ every step is saved in the activity log",
    },
  },
  logos: {
    type: "logos",
    data: { label: "works with the AI you already use", items: [{ name: "Claude" }, { name: "ChatGPT" }] },
  },
  connect: {
    type: "connect",
    data: {
      heading: "Connect Claude, ChatGPT or Gemini in one minute",
      body: "Copy your site's link into your AI app. It asks you to sign in, then sees only the tools your role allows. No new account, no extra AI bill from us.",
      tags: "Claude\nChatGPT\nGemini\nMCP",
      step1: "1 · copy your site link",
      url: "https://harbour-cafe.example/mcp",
      step2: "2 · your AI now sees",
      toolsTitle: "harbour-cafe.example · role: owner · apps: shop, events",
      items: [
        { name: "create_draft_post", text: "write a post" },
        { name: "create_draft_page", text: "build a page from blocks" },
      ],
    },
  },
  rules: {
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
  roles: {
    type: "roles",
    data: {
      heading: "Every person gets their own menu",
      intro:
        "The AI acts as the person who connected it. A writer's AI can write posts. Only an owner's AI can suggest a new design.",
      items: [
        { name: "Owner", tools: "Posts\nPages\nPhotos\nDesign proposals\nShop drafts" },
        { name: "Editor", tools: "Posts\nPages\nPhotos\nShop drafts" },
      ],
    },
  },
  apps: {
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
      ],
    },
  },
  band: {
    type: "band",
    data: {
      heading: "Under the hood",
      items: [
        {
          title: "Your own Cloudflare",
          body: "Runs on your account, on the free plan. Your data never sits on our servers.",
        },
        {
          title: "One site per customer",
          body: "Nothing is shared between customers: not data, not AI access.",
        },
      ],
    },
  },
  plans: {
    type: "plans",
    data: {
      monthly: "Monthly",
      yearly: "Yearly · 2 months free",
      note: "Your AI subscription (Claude, ChatGPT or Gemini) is yours. We never resell AI or add a charge on top.",
      items: [
        {
          name: "Self-hosted",
          for: "For people who like to do it themselves",
          price: "€0",
          per: "forever",
          note: "needs a free Cloudflare account",
          features:
            "All core features\nAI drafts and proposals\n2 languages, unlimited pages\nCommunity help",
          link: { label: "Install free", href: "/en/contact/" },
        },
        {
          name: "Set up for you",
          for: "For businesses that want it done",
          price: "€29",
          yearPrice: "€24",
          per: "/ month",
          note: "billed €290 once a year on the yearly plan",
          best: true,
          features:
            "Everything in Self-hosted\nWe install it on your Cloudflare\nUpdates and daily backups\nAI connected and profile written with you\nEmail help in 1 working day",
          link: { label: "Start 14-day trial", href: "/en/contact/" },
        },
      ],
    },
  },
  compare: {
    type: "compare",
    data: {
      heading: "What each plan includes",
      columns: "Self-hosted | Set up for you | Agency",
      items: [
        { label: "Posts, pages and photos", values: "✓ | ✓ | ✓" },
        { label: "Connect your own AI", values: "✓ | ✓ | ✓" },
      ],
    },
  },
  costs: {
    type: "costs",
    data: {
      heading: "What a small business really pays",
      body: "An example: a café with a website in two languages, a shop and a monthly newsletter.",
      items: [
        { what: "Cloudflare hosting", who: "free plan, paid to nobody", price: "€0" },
        { what: "Your web address", who: "paid to your domain company", price: "≈ €1 / month" },
      ],
    },
  },
  mosaic: {
    type: "mosaic",
    data: {
      heading: "Our office",
      photos: [{ mediaId: "0000000000PH00000000000004" }, { mediaId: "0000000000PH00000000000007" }],
    },
  },
  embed: {
    type: "embed",
    data: { heading: "A film we like", items: [{ link: "https://www.youtube.com/watch?v=aqz-KE-bpKQ" }] },
  },
  jobs: {
    type: "jobs",
    data: {
      heading: "Want to build this with us?",
      intro: "We hire slowly and remote-friendly in Europe. Persian or German is a plus.",
      items: [
        {
          title: "Senior TypeScript engineer",
          meta: "remote · EU · full time",
          link: { label: "Apply", href: "/en/contact/" },
        },
        {
          title: "Customer success (Persian)",
          meta: "Berlin or remote · part time",
          link: { label: "Apply", href: "/en/contact/" },
        },
      ],
    },
  },
} satisfies Record<string, SampleBlock>;
