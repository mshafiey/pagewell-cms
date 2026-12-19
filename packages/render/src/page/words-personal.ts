import type { Locale } from "@pagewell/schemas";

/** Words of the personal sections (walks, books, packing). */
export type PersonalUi = {
  km: string;
  mi: string;
  m: string;
  ft: string;
  distance: string;
  climb: string;
  time: string;
  all: string;
  units: string;
  packed: string;
  note: string;
  bookTitle: string;
  why: string;
  recSubject: string;
};

export const PERSONAL_UI: Record<Locale, PersonalUi> = {
  en: {
    km: "km",
    mi: "miles",
    m: "m",
    ft: "ft",
    distance: "distance",
    climb: "climb",
    time: "time",
    all: "All",
    units: "Units",
    packed: "packed",
    note: "My note",
    bookTitle: "Book title and author",
    why: "Why should I read it?",
    recSubject: "Book recommendation",
  },
  fa: {
    km: "کیلومتر",
    mi: "مایل",
    m: "متر",
    ft: "فوت",
    distance: "مسافت",
    climb: "صعود",
    time: "زمان",
    all: "همه",
    units: "واحد",
    packed: "بسته شد",
    note: "یادداشت من",
    bookTitle: "نام کتاب و نویسنده",
    why: "چرا باید بخوانمش؟",
    recSubject: "پیشنهاد کتاب",
  },
  de: {
    km: "km",
    mi: "Meilen",
    m: "m",
    ft: "Fuß",
    distance: "Strecke",
    climb: "Aufstieg",
    time: "Dauer",
    all: "Alle",
    units: "Einheiten",
    packed: "eingepackt",
    note: "Meine Notiz",
    bookTitle: "Buchtitel und Autor",
    why: "Warum sollte ich es lesen?",
    recSubject: "Buchempfehlung",
  },
};
