import type { SamplePage } from "@pagewell/core/sandbox";
import { HOME_DE } from "./company.home.de.js";
import { HOME_EN, HOME_FA } from "./company.home.js";
import { COMPANY_ABOUT_PAGE } from "./company.pages.about.js";
import { FEATURES_DE } from "./company.pages.features.de.js";
import { FEATURES_FA } from "./company.pages.features.fa.js";
import { FEATURES_EN } from "./company.pages.features.js";
import { COMPANY_PRICING_PAGE } from "./company.pages.pricing.js";

// The Orbita sample's pages: Home, Features, Pricing, About, Contact. The blog is a category list.

const way = (title: string, body: string, label: string, href: string) => ({
  title,
  body,
  link: { label, href },
});

const CONTACT: SamplePage = {
  key: "contact",
  t: {
    en: {
      title: "Contact",
      slug: "contact",
      blocks: [
        {
          type: "hero",
          data: {
            heading: "Talk to a person, not a bot",
            subheading:
              "Yes, we build AI tools. But every message here is read and answered by someone on our team, usually within one working day.",
          },
        },
        {
          type: "contact",
          data: {
            heading: "Write to us",
            intro:
              "A demo, prices and plans, help with your site or a press question: tell us what it is about.",
            address: "Example Street 12, 10115 Berlin",
            phone: "+49 30 555 0199",
            email: "hello@orbita.example",
            hours: "Monday to Friday, 9:00 to 17:00. We answer in English, German or Persian.",
            showMap: false,
            topics: "A demo\nPrices and plans\nHelp with my site\nPress",
            slotsTitle: "// book a demo",
            slotsText:
              "20 minutes on video. We connect an AI to a copy of your site and show the first drafts live.",
            slots: "Tue 10:00\nTue 14:00\nTue 16:00\nWed 10:00\nWed 14:00\nWed 16:00",
          },
        },
        {
          type: "cards",
          data: {
            heading: "Other ways",
            cards: [
              way(
                "Help center",
                "Short guides for every screen, in both languages.",
                "Open guides",
                "/en/category/guides/",
              ),
              way(
                "Report a security issue",
                "Found something? Write to security@orbita.example. We reply within 24 hours.",
                "Our security rules",
                "/en/features/",
              ),
              way(
                "Partners and agencies",
                "Build sites for clients on Orbita, with your own logo.",
                "Agency plan",
                "/en/pricing/",
              ),
            ],
          },
        },
        {
          type: "newsletter",
          data: {
            heading: "One useful email a month",
            body: "New features, one customer story and one AI tip you can use the same day. No spam, leave with one click.",
            button: "Subscribe",
          },
        },
      ],
    },
    fa: {
      title: "تماس",
      slug: "تماس",
      blocks: [
        {
          type: "hero",
          data: {
            heading: "با یک آدم صحبت کنید، نه یک ربات",
            subheading:
              "بله، ما ابزار هوش مصنوعی می‌سازیم. اما هر پیامی که اینجا بفرستید را یکی از اعضای تیم می‌خواند و جواب می‌دهد، معمولاً در یک روز کاری.",
          },
        },
        {
          type: "contact",
          data: {
            heading: "برای ما بنویسید",
            intro: "دمو، قیمت و پلن، کمک برای سایتتان یا پرسش رسانه‌ای: بگویید موضوع چیست.",
            address: "برلین، خیابان نمونه، پلاک ۱۲",
            phone: "+49 30 555 0199",
            email: "hello@orbita.example",
            hours: "دوشنبه تا جمعه، ساعت ۹ تا ۱۷. به انگلیسی، آلمانی یا فارسی جواب می‌دهیم.",
            showMap: false,
            topics: "دمو\nقیمت و پلن\nکمک برای سایتم\nرسانه",
            slotsTitle: "// رزرو دمو",
            slotsText:
              "۲۰ دقیقه تماس تصویری. یک هوش مصنوعی را به نسخه‌ای از سایت شما وصل می‌کنیم و اولین پیش‌نویس‌ها را زنده نشان می‌دهیم.",
            slots: "سه‌شنبه ۱۰:۰۰\nسه‌شنبه ۱۴:۰۰\nسه‌شنبه ۱۶:۰۰\nچهارشنبه ۱۰:۰۰\nچهارشنبه ۱۴:۰۰\nچهارشنبه ۱۶:۰۰",
          },
        },
        {
          type: "cards",
          data: {
            heading: "راه‌های دیگر",
            cards: [
              way(
                "مرکز راهنما",
                "راهنمای کوتاه برای هر صفحه، به دو زبان.",
                "باز کردن راهنما",
                "/fa/category/راهنما/",
              ),
              way(
                "گزارش مشکل امنیتی",
                "چیزی پیدا کردید؟ به نشانی ایمیل امنیت ما بنویسید. ظرف ۲۴ ساعت جواب می‌دهیم.",
                "قانون‌های امنیتی ما",
                "/fa/امکانات/",
              ),
              way(
                "همکاران و آژانس‌ها",
                "با لوگوی خودتان روی اوربیتا برای مشتری سایت بسازید.",
                "پلن آژانس",
                "/fa/قیمت/",
              ),
            ],
          },
        },
        {
          type: "newsletter",
          data: {
            heading: "ماهی یک ایمیل مفید",
            body: "امکانات تازه، یک داستان مشتری و یک نکته هوش مصنوعی که همان روز به کار می‌آید. بدون هرزنامه، لغو با یک کلیک.",
            button: "عضویت",
          },
        },
      ],
    },
    de: {
      title: "Kontakt",
      slug: "kontakt",
      blocks: [
        {
          type: "hero",
          data: {
            heading: "Sprechen Sie mit einem Menschen, nicht mit einem Bot",
            subheading:
              "Ja, wir bauen KI-Werkzeuge. Aber jede Nachricht hier wird von jemandem aus unserem Team gelesen und beantwortet, meist innerhalb eines Werktags.",
          },
        },
        {
          type: "contact",
          data: {
            heading: "Schreiben Sie uns",
            intro:
              "Eine Demo, Preise und Tarife, Hilfe mit Ihrer Website oder eine Presseanfrage: Sagen Sie uns, worum es geht.",
            address: "Beispielstraße 12, 10115 Berlin",
            phone: "+49 30 555 0199",
            email: "hello@orbita.example",
            hours:
              "Montag bis Freitag, 9:00 bis 17:00 Uhr. Wir antworten auf Englisch, Deutsch oder Persisch.",
            showMap: false,
            topics: "Eine Demo\nPreise und Tarife\nHilfe mit meiner Website\nPresse",
            slotsTitle: "// demo buchen",
            slotsText:
              "20 Minuten per Video. Wir verbinden eine KI mit einer Kopie Ihrer Website und zeigen die ersten Entwürfe live.",
            slots: "Di 10:00\nDi 14:00\nDi 16:00\nMi 10:00\nMi 14:00\nMi 16:00",
          },
        },
        {
          type: "cards",
          data: {
            heading: "Weitere Wege",
            cards: [
              way(
                "Hilfebereich",
                "Kurze Anleitungen zu jeder Ansicht, in beiden Sprachen.",
                "Anleitungen öffnen",
                "/de/category/anleitungen/",
              ),
              way(
                "Sicherheitsproblem melden",
                "Etwas gefunden? Schreiben Sie an security@orbita.example. Wir antworten innerhalb von 24 Stunden.",
                "Unsere Sicherheitsregeln",
                "/de/funktionen/",
              ),
              way(
                "Partner und Agenturen",
                "Bauen Sie mit Orbita Websites für Ihre Kunden, mit Ihrem eigenen Logo.",
                "Agenturtarif",
                "/de/preise/",
              ),
            ],
          },
        },
        {
          type: "newsletter",
          data: {
            heading: "Eine nützliche E-Mail im Monat",
            body: "Neue Funktionen, eine Kundengeschichte und ein KI-Tipp, den Sie noch am selben Tag nutzen können. Kein Spam, Abmeldung mit einem Klick.",
            button: "Abonnieren",
          },
        },
      ],
    },
  },
};

export const COMPANY_PAGES: SamplePage[] = [
  {
    key: "home",
    home: true,
    t: {
      en: { title: "Home", slug: "home", blocks: HOME_EN },
      fa: { title: "خانه", slug: "خانه", blocks: HOME_FA },
      de: { title: "Startseite", slug: "startseite", blocks: HOME_DE },
    },
  },
  {
    key: "features",
    t: {
      en: { title: "Features", slug: "features", blocks: FEATURES_EN },
      fa: { title: "امکانات", slug: "امکانات", blocks: FEATURES_FA },
      de: { title: "Funktionen", slug: "funktionen", blocks: FEATURES_DE },
    },
  },
  COMPANY_PRICING_PAGE,
  COMPANY_ABOUT_PAGE,
  CONTACT,
];
