import type { SamplePage } from "@pagewell/core/sandbox";
import { books } from "./personal.books.list.js";
import { PHOTOS } from "./personal.photos.js";

// Sam's Books page: reading goal, shelves as tabs, a language filter,
// stars and a short honest note per book, and "recommend me a book". The books: personal.books.list.ts.

const en: SamplePage["t"]["en"]["blocks"] = [
  {
    type: "hero",
    data: {
      mediaId: PHOTOS.books.ref,
      heading: "Everything I read, with a short honest note",
      subheading:
        "Mostly nature writing, travel and poetry, in English, Persian and German. Open a book to read my note.",
    },
  },
  {
    type: "books",
    data: {
      heading: "My bookshelf",
      goalLabel: "Reading goal 2026",
      goalDone: 23,
      goalTotal: 30,
      goalNote: "7 to go, and five weeks left. It will be close.",
      items: books("en"),
    },
  },
  {
    type: "recommend",
    data: {
      kicker: "Your turn",
      mediaId: PHOTOS.desk.ref,
      heading: "Recommend me a book",
      intro:
        "Something with walking, mountains or long slow journeys. I read every suggestion and answer the good ones in the Sunday letter.",
      button: "Send suggestion",
    },
  },
];

const fa: SamplePage["t"]["fa"]["blocks"] = [
  {
    type: "hero",
    data: {
      mediaId: PHOTOS.books.ref,
      heading: "هرچه خواندم، با یک یادداشت کوتاه و صادقانه",
      subheading:
        "بیشتر نوشته‌های طبیعت، سفر و شعر، به انگلیسی، فارسی و آلمانی. کتابی را باز کنید تا یادداشتم را بخوانید.",
    },
  },
  {
    type: "books",
    data: {
      heading: "قفسه کتاب من",
      goalLabel: "هدف مطالعه ۱۴۰۵",
      goalDone: 23,
      goalTotal: 30,
      goalNote: "۷ تا مانده و پنج هفته وقت. نفس‌گیر می‌شود.",
      items: books("fa"),
    },
  },
  {
    type: "recommend",
    data: {
      kicker: "نوبت شما",
      mediaId: PHOTOS.desk.ref,
      heading: "به من یک کتاب پیشنهاد کنید",
      intro:
        "چیزی درباره راه رفتن، کوه یا سفرهای طولانی و آرام. همه پیشنهادها را می‌خوانم و به خوب‌هایش در نامه یکشنبه جواب می‌دهم.",
      button: "ارسال پیشنهاد",
    },
  },
];

const de: SamplePage["t"]["de"]["blocks"] = [
  {
    type: "hero",
    data: {
      mediaId: PHOTOS.books.ref,
      heading: "Alles, was ich lese, mit einer kurzen ehrlichen Notiz",
      subheading:
        "Vor allem Naturbücher, Reiseberichte und Gedichte, auf Englisch, Persisch und Deutsch. Öffne ein Buch, um meine Notiz zu lesen.",
    },
  },
  {
    type: "books",
    data: {
      heading: "Mein Bücherregal",
      goalLabel: "Leseziel 2026",
      goalDone: 23,
      goalTotal: 30,
      goalNote: "Noch 7, und noch fünf Wochen. Das wird knapp.",
      items: books("de"),
    },
  },
  {
    type: "recommend",
    data: {
      kicker: "Du bist dran",
      mediaId: PHOTOS.desk.ref,
      heading: "Empfiehl mir ein Buch",
      intro:
        "Etwas mit Wandern, Bergen oder langen, langsamen Reisen. Ich lese jeden Vorschlag und antworte auf die guten im Sonntagsbrief.",
      button: "Vorschlag senden",
    },
  },
];

export const PERSONAL_BOOKS_PAGE: SamplePage = {
  key: "books",
  t: {
    en: { title: "Books", slug: "books", blocks: en },
    fa: { title: "کتاب‌ها", slug: "کتاب-ها", blocks: fa },
    de: { title: "Bücher", slug: "buecher", blocks: de },
  },
};
