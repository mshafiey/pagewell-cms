import type { ListType, Locale } from "@pagewell/schemas";

type StarterWords = {
  /** What a new section says until somebody types over it. */
  starter: string;
  newPage: string;
  /** The first name of a new list. */
  newList: Record<ListType, string>;
};

/** The first words of new things on the website, in the language of the page. */
export const STARTER_WORDS: Record<Locale, StarterWords> = {
  en: {
    starter: "Write here",
    newPage: "New page",
    newList: {
      prices: "Prices",
      hours: "Opening hours",
      people: "People",
      questions: "Questions",
      numbers: "Numbers",
      timeline: "Timeline",
      steps: "Steps",
      reviews: "Reviews",
    },
  },
  fa: {
    starter: "اینجا بنویسید",
    newPage: "صفحه تازه",
    newList: {
      prices: "قیمت‌ها",
      hours: "ساعت کاری",
      people: "افراد",
      questions: "پرسش‌ها",
      numbers: "اعداد",
      timeline: "گاه‌شمار",
      steps: "گام‌ها",
      reviews: "نظرها",
    },
  },
  de: {
    starter: "Hier schreiben",
    newPage: "Neue Seite",
    newList: {
      prices: "Preise",
      hours: "Öffnungszeiten",
      people: "Personen",
      questions: "Fragen",
      numbers: "Zahlen",
      timeline: "Zeitleiste",
      steps: "Schritte",
      reviews: "Bewertungen",
    },
  },
};
