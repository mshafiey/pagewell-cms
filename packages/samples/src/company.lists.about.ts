import type { SampleList } from "@pagewell/core/sandbox";

// The lists of the company sample's About page: numbers, team and story (`listRef(3)` to `listRef(5)`).

export const ABOUT_LISTS: SampleList[] = [
  {
    type: "numbers",
    t: {
      en: { name: "About" },
      fa: { name: "درباره ما" },
      de: { name: "Über uns" },
    },
    entries: [
      {
        t: {
          en: { value: "2023", label: "founded in Berlin" },
          fa: { value: "۲۰۲۳", label: "تأسیس در برلین" },
          de: { value: "2023", label: "in Berlin gegründet" },
        },
      },
      {
        t: {
          en: { value: "8", label: "people on the team" },
          fa: { value: "۸", label: "نفر در تیم" },
          de: { value: "8", label: "Menschen im Team" },
        },
      },
      {
        t: {
          en: { value: "640", label: "sites running" },
          fa: { value: "۶۴۰", label: "سایت فعال" },
          de: { value: "640", label: "aktive Websites" },
        },
      },
      {
        t: {
          en: { value: "31k", label: "AI drafts approved" },
          fa: { value: "۳۱ هزار", label: "پیش‌نویس تأییدشده" },
          de: { value: "31.000", label: "KI-Entwürfe freigegeben" },
        },
      },
    ],
  },
  {
    type: "people",
    t: {
      en: { name: "Eight people, five languages" },
      fa: { name: "هشت نفر، پنج زبان" },
      de: { name: "Acht Menschen, fünf Sprachen" },
    },
    entries: [
      {
        t: {
          en: { name: "Mina Rahimi", role: "Co-founder, product" },
          fa: { name: "مینا رحیمی", role: "هم‌بنیان‌گذار، محصول" },
          de: { name: "Mina Rahimi", role: "Mitgründerin, Produkt" },
        },
      },
      {
        t: {
          en: { name: "Jonas Becker", role: "Co-founder, engineering" },
          fa: { name: "یوناس بکر", role: "هم‌بنیان‌گذار، فنی" },
          de: { name: "Jonas Becker", role: "Mitgründer, Technik" },
        },
      },
      {
        t: {
          en: { name: "Sara Moradi", role: "Design" },
          fa: { name: "سارا مرادی", role: "طراحی" },
          de: { name: "Sara Moradi", role: "Design" },
        },
      },
      {
        t: {
          en: { name: "Tom Weiss", role: "AI and safety" },
          fa: { name: "تام وایس", role: "هوش مصنوعی و ایمنی" },
          de: { name: "Tom Weiss", role: "KI und Sicherheit" },
        },
      },
      {
        t: {
          en: { name: "Leila Karimi", role: "Customer success" },
          fa: { name: "لیلا کریمی", role: "موفقیت مشتری" },
          de: { name: "Leila Karimi", role: "Kundenbetreuung" },
        },
      },
      {
        t: {
          en: { name: "Ali Haddad", role: "Engineering" },
          fa: { name: "علی حداد", role: "فنی" },
          de: { name: "Ali Haddad", role: "Technik" },
        },
      },
      {
        t: {
          en: { name: "Nora Schmidt", role: "Growth" },
          fa: { name: "نورا اشمیت", role: "رشد" },
          de: { name: "Nora Schmidt", role: "Wachstum" },
        },
      },
      {
        t: {
          en: { name: "Reza Tavakoli", role: "Support" },
          fa: { name: "رضا توکلی", role: "پشتیبانی" },
          de: { name: "Reza Tavakoli", role: "Support" },
        },
      },
    ],
  },
  {
    type: "timeline",
    t: {
      en: { name: "How we got here" },
      fa: { name: "چطور به اینجا رسیدیم" },
      de: { name: "Unser Weg bis hierher" },
    },
    entries: [
      {
        t: {
          en: {
            when: "2023",
            title: "The bakery problem",
            body: "Two friends, one website that took a week to change.",
          },
          fa: { when: "۲۰۲۳", title: "مشکل نانوایی", body: "دو دوست و سایتی که تغییرش یک هفته طول کشید." },
          de: {
            when: "2023",
            title: "Das Bäckerei-Problem",
            body: "Zwei Freunde und eine Website, deren Änderung eine Woche dauerte.",
          },
        },
      },
      {
        t: {
          en: { when: "2024", title: "First 50 sites", body: "Free on Cloudflare, in English and Persian." },
          fa: { when: "۲۰۲۴", title: "۵۰ سایت اول", body: "رایگان روی کلادفلر، به انگلیسی و فارسی." },
          de: {
            when: "2024",
            title: "Die ersten 50 Websites",
            body: "Kostenlos auf Cloudflare, auf Englisch und Persisch.",
          },
        },
      },
      {
        t: {
          en: {
            when: "2025",
            title: "Bring your own AI",
            body: "Claude, ChatGPT and Gemini can now prepare drafts.",
          },
          fa: {
            when: "۲۰۲۵",
            title: "هوش مصنوعی خودتان",
            body: "Claude، ChatGPT و Gemini حالا می‌توانند پیش‌نویس آماده کنند.",
          },
          de: {
            when: "2025",
            title: "Ihre eigene KI",
            body: "Claude, ChatGPT und Gemini können jetzt Entwürfe vorbereiten.",
          },
        },
      },
      {
        t: {
          en: {
            when: "2026",
            title: "Proposals and apps",
            body: "AI suggests designs; apps teach it new skills.",
          },
          fa: {
            when: "۲۰۲۶",
            title: "پیشنهاد و اپ",
            body: "هوش مصنوعی طراحی پیشنهاد می‌دهد؛ اپ‌ها مهارت تازه یاد می‌دهند.",
          },
          de: {
            when: "2026",
            title: "Vorschläge und Apps",
            body: "Die KI schlägt Designs vor, Apps bringen ihr Neues bei.",
          },
        },
      },
      {
        t: {
          en: { when: "Next", title: "Telegram and voice", body: "Talk to your site's AI from your phone." },
          fa: { when: "بعدی", title: "تلگرام و صدا", body: "از گوشی با هوش مصنوعی سایتتان حرف بزنید." },
          de: {
            when: "Demnächst",
            title: "Telegram und Sprache",
            body: "Sprechen Sie vom Handy aus mit der KI Ihrer Website.",
          },
        },
      },
    ],
  },
];
