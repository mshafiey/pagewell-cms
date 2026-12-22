import type { SamplePage } from "@pagewell/core/sandbox";
import { PHOTOS } from "./personal.photos.js";

// Sam's Contact page: the contact form, the two group walks for readers and the Sunday letter.

const EMAIL = "hello@example.com";

const en: SamplePage["t"]["en"]["blocks"] = [
  {
    type: "hero",
    data: {
      mediaId: PHOTOS.desk.ref,
      heading: "Write to me",
      subheading:
        "A question about a route, a book you think I should read, or just hello. I answer every message, usually within a week.",
    },
  },
  {
    type: "contact",
    data: {
      heading: "Send a message",
      intro:
        "Tell me which route and when you are going, or where you like to walk. I read everything on Sunday mornings with a big cup of tea. Your email is only used to answer you.",
      email: EMAIL,
      showMap: false,
    },
  },
  {
    type: "cards",
    data: {
      heading: "Small group walks for readers",
      cards: [
        {
          title: "Spring: Kaiserstuhl vineyards",
          body: "Saturday 17 April 2027 · 14 km · 3 places left. Eight people, one easy route and a picnic. Free, you only pay for your train.",
        },
        {
          title: "Autumn: Ravenna gorge",
          body: "Saturday 9 October 2027 · 9 km · sign-up opens in May. Waterfalls, the viaduct and soup at the hut.",
        },
      ],
    },
  },
  {
    type: "newsletter",
    data: {
      heading: "Also get the Sunday letter",
      body: "Every other Sunday: one note, one book, one photo. Leave with one click. I never share your email.",
      button: "Send it to me",
    },
  },
];

const fa: SamplePage["t"]["fa"]["blocks"] = [
  {
    type: "hero",
    data: {
      mediaId: PHOTOS.desk.ref,
      heading: "برایم بنویسید",
      subheading:
        "پرسشی درباره یک مسیر، کتابی که فکر می‌کنید باید بخوانم، یا فقط یک سلام. به همه پیام‌ها جواب می‌دهم، معمولاً تا یک هفته.",
    },
  },
  {
    type: "contact",
    data: {
      heading: "ارسال پیام",
      intro:
        "بگویید کدام مسیر را و کی می‌روید، یا کجا راه رفتن را دوست دارید. همه را صبح یکشنبه با یک لیوان بزرگ چای می‌خوانم. ایمیل شما فقط برای پاسخ استفاده می‌شود.",
      email: EMAIL,
      showMap: false,
    },
  },
  {
    type: "cards",
    data: {
      heading: "پیاده‌روی گروهی کوچک برای خواننده‌ها",
      cards: [
        {
          title: "بهار: تاکستان‌های کایزرشتول",
          body: "شنبه ۲۸ فروردین ۱۴۰۶ · ۱۴ کیلومتر · ۳ جای خالی. هشت نفر، یک مسیر آسان و یک پیک‌نیک. رایگان؛ فقط هزینه قطارتان را می‌دهید.",
        },
        {
          title: "پاییز: دره راونا",
          body: "شنبه ۱۷ مهر ۱۴۰۶ · ۹ کیلومتر · ثبت‌نام از اردیبهشت. آبشارها، پل راه‌آهن و سوپ کلبه.",
        },
      ],
    },
  },
  {
    type: "newsletter",
    data: {
      heading: "نامه یکشنبه را هم بگیرید",
      body: "یکشنبه در میان: یک یادداشت، یک کتاب، یک عکس. با یک کلیک لغو کنید. ایمیل شما را با کسی قسمت نمی‌کنم.",
      button: "برایم بفرست",
    },
  },
];

const de: SamplePage["t"]["de"]["blocks"] = [
  {
    type: "hero",
    data: {
      mediaId: PHOTOS.desk.ref,
      heading: "Schreib mir",
      subheading:
        "Eine Frage zu einer Route, ein Buch, das ich lesen sollte, oder einfach Hallo. Ich beantworte jede Nachricht, meist innerhalb einer Woche.",
    },
  },
  {
    type: "contact",
    data: {
      heading: "Nachricht senden",
      intro:
        "Erzähl mir, welche Route du gehst und wann, oder wo du gern wanderst. Ich lese alles am Sonntagmorgen bei einer großen Tasse Tee. Deine E-Mail-Adresse nutze ich nur, um dir zu antworten.",
      email: EMAIL,
      showMap: false,
    },
  },
  {
    type: "cards",
    data: {
      heading: "Kleine Gruppenwanderungen für Leser",
      cards: [
        {
          title: "Frühling: Weinberge am Kaiserstuhl",
          body: "Samstag, 17. April 2027 · 14 km · noch 3 Plätze frei. Acht Leute, eine leichte Route und ein Picknick. Kostenlos, du zahlst nur deine Bahnfahrt.",
        },
        {
          title: "Herbst: Ravennaschlucht",
          body: "Samstag, 9. Oktober 2027 · 9 km · Anmeldung ab Mai. Wasserfälle, das Viadukt und Suppe in der Hütte.",
        },
      ],
    },
  },
  {
    type: "newsletter",
    data: {
      heading: "Hol dir auch den Sonntagsbrief",
      body: "Jeden zweiten Sonntag: eine Notiz, ein Buch, ein Foto. Mit einem Klick abbestellt. Deine E-Mail-Adresse gebe ich nie weiter.",
      button: "Schick ihn mir",
    },
  },
];

export const PERSONAL_CONTACT_PAGE: SamplePage = {
  key: "contact",
  t: {
    en: { title: "Contact", slug: "contact", blocks: en },
    fa: { title: "تماس", slug: "تماس", blocks: fa },
    de: { title: "Kontakt", slug: "kontakt", blocks: de },
  },
};
