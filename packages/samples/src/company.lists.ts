import { listRef, type SampleList } from "@pagewell/core/sandbox";
import { ABOUT_LISTS } from "./company.lists.about.js";

// The company sample's lists, in every language. Pages show them with `list-*` blocks.

/** The `listId` of each list, for the pages' blocks. */
export const LISTS = {
  homeNumbers: listRef(0),
  howItWorks: listRef(1),
  pricingQuestions: listRef(2),
  aboutNumbers: listRef(3),
  team: listRef(4),
  story: listRef(5),
};

/** In the order of `LISTS`: `listRef(n)` is the n-th list. */
export const COMPANY_LISTS: SampleList[] = [
  {
    type: "numbers",
    t: {
      en: { name: "Home" },
      fa: { name: "خانه" },
      de: { name: "Startseite" },
    },
    entries: [
      {
        t: {
          en: { value: "€0", label: "hosting on the free plan" },
          fa: { value: "۰ یورو", label: "میزبانی در پلن رایگان" },
          de: { value: "0 €", label: "Hosting im kostenlosen Tarif" },
        },
      },
      {
        t: {
          en: { value: "100%", label: "AI work saved as drafts" },
          fa: { value: "۱۰۰٪", label: "کار هوش مصنوعی به‌صورت پیش‌نویس" },
          de: { value: "100 %", label: "der KI-Arbeit als Entwurf gespeichert" },
        },
      },
      {
        t: {
          en: { value: "2", label: "languages, one site" },
          fa: { value: "۲", label: "زبان، یک سایت" },
          de: { value: "2", label: "Sprachen, eine Website" },
        },
      },
    ],
  },
  {
    type: "steps",
    t: {
      en: { name: "Three steps, then it learns" },
      fa: { name: "سه قدم، بعد خودش یاد می‌گیرد" },
      de: { name: "Drei Schritte, dann lernt sie" },
    },
    entries: [
      {
        t: {
          en: {
            title: "Connect your AI",
            body: "Copy one link into Claude, ChatGPT or Gemini. It now sees your site's own menu of tools.",
          },
          fa: {
            title: "هوش مصنوعی را وصل کنید",
            body: "یک پیوند را در Claude، ChatGPT یا Gemini بگذارید. حالا منوی ابزارهای سایت شما را می‌بیند.",
          },
          de: {
            title: "KI verbinden",
            body: "Kopieren Sie einen Link in Claude, ChatGPT oder Gemini. Ihre KI sieht nun das Werkzeugmenü Ihrer Website.",
          },
        },
      },
      {
        t: {
          en: {
            title: "Tell it about your business",
            body: "Who you are, who you serve, how you speak. It keeps this as your profile.",
          },
          fa: {
            title: "از کسب‌وکارتان بگویید",
            body: "کی هستید، به چه کسانی خدمت می‌دهید، چطور حرف می‌زنید. این را به‌عنوان پروفایل نگه می‌دارد.",
          },
          de: {
            title: "Vom Unternehmen erzählen",
            body: "Wer Sie sind, für wen Sie da sind, wie Sie sprechen. Das bleibt als Ihr Profil gespeichert.",
          },
        },
      },
      {
        t: {
          en: {
            title: "Approve its work",
            body: "Drafts and proposals wait in your admin. One tap to approve or reject.",
          },
          fa: {
            title: "کارش را تأیید کنید",
            body: "پیش‌نویس‌ها و پیشنهادها در پنل شما منتظرند. یک لمس برای تأیید یا رد.",
          },
          de: {
            title: "Arbeit freigeben",
            body: "Entwürfe und Vorschläge warten in Ihrem Adminbereich. Ein Tipp genügt zum Freigeben oder Ablehnen.",
          },
        },
      },
    ],
  },
  {
    type: "questions",
    t: {
      en: { name: "Questions before you start" },
      fa: { name: "پرسش‌های پیش از شروع" },
      de: { name: "Fragen vor dem Start" },
    },
    entries: [
      {
        t: {
          en: {
            question: "Is the free plan really free?",
            answer:
              "Yes. Orbita runs inside Cloudflare's free plan, which is enough for most small business sites: thousands of visitors a day.",
          },
          fa: {
            question: "پلن رایگان واقعاً رایگان است؟",
            answer:
              "بله. اوربیتا داخل پلن رایگان کلادفلر اجرا می‌شود که برای بیشتر سایت‌های کسب‌وکار کوچک کافی است: هزاران بازدید در روز.",
          },
          de: {
            question: "Ist der kostenlose Tarif wirklich kostenlos?",
            answer:
              "Ja. Orbita läuft im kostenlosen Tarif von Cloudflare. Der reicht für die meisten Websites kleiner Unternehmen: Tausende Besucher am Tag.",
          },
        },
      },
      {
        t: {
          en: {
            question: "Do I need my own AI subscription?",
            answer:
              "Only to use the AI features. Everything else works without it. Most people already pay for Claude, ChatGPT or Gemini.",
          },
          fa: {
            question: "به اشتراک هوش مصنوعی خودم نیاز دارم؟",
            answer:
              "فقط برای امکانات هوش مصنوعی. بقیه چیزها بدون آن کار می‌کند. بیشتر افراد همین حالا Claude، ChatGPT یا Gemini دارند.",
          },
          de: {
            question: "Brauche ich ein eigenes KI-Abo?",
            answer:
              "Nur für die KI-Funktionen. Alles andere funktioniert auch ohne. Die meisten bezahlen ohnehin schon für Claude, ChatGPT oder Gemini.",
          },
        },
      },
      {
        t: {
          en: {
            question: "Can my AI publish by mistake?",
            answer:
              "No. AI tools can only create drafts and proposals. Publishing is a button only a person can press.",
          },
          fa: {
            question: "ممکن است هوش مصنوعی‌ام اشتباهی چیزی را منتشر کند؟",
            answer:
              "نه. ابزارهای هوش مصنوعی فقط پیش‌نویس و پیشنهاد می‌سازند. انتشار دکمه‌ای است که فقط یک آدم می‌تواند بزند.",
          },
          de: {
            question: "Kann meine KI aus Versehen etwas veröffentlichen?",
            answer:
              "Nein. KI-Werkzeuge können nur Entwürfe und Vorschläge anlegen. Auf „Veröffentlichen“ kann nur ein Mensch klicken.",
          },
        },
      },
      {
        t: {
          en: {
            question: "Can I move from “Set up for you” to Self-hosted?",
            answer:
              "Any time. The site already lives on your Cloudflare account, so nothing moves. You just stop paying us.",
          },
          fa: {
            question: "می‌توانم از «راه‌اندازی برای شما» به پلن رایگان بروم؟",
            answer:
              "هر زمان. سایت از اول روی حساب کلادفلر شماست، پس چیزی جابه‌جا نمی‌شود. فقط دیگر به ما پرداخت نمی‌کنید.",
          },
          de: {
            question: "Kann ich von „Für Sie eingerichtet“ zu „Selbst gehostet“ wechseln?",
            answer:
              "Jederzeit. Die Website liegt schon auf Ihrem Cloudflare-Konto, es muss also nichts umziehen. Sie bezahlen uns einfach nicht mehr.",
          },
        },
      },
      {
        t: {
          en: {
            question: "Do you offer discounts for non-profits?",
            answer: "Yes, 50% on “Set up for you”. Write to us from the contact page.",
          },
          fa: {
            question: "برای سازمان‌های غیرانتفاعی تخفیف دارید؟",
            answer: "بله، ۵۰٪ روی «راه‌اندازی برای شما». از صفحه تماس برایمان بنویسید.",
          },
          de: {
            question: "Gibt es Rabatt für gemeinnützige Organisationen?",
            answer: "Ja, 50 % auf „Für Sie eingerichtet“. Schreiben Sie uns über die Kontaktseite.",
          },
        },
      },
    ],
  },
  ...ABOUT_LISTS,
];
