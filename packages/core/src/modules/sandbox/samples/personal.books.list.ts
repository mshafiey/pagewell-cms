import type { Locale } from "@pagewell/schemas";

// Sam's books in every language, for the Books page and the shorter home shelf.

type Shelf = "read" | "reading" | "next";
type Lang = Locale;
type Book = {
  shelf: Shelf;
  lang: Lang;
  year: string;
  stars?: number;
  en: [title: string, author: string, note: string, line?: string];
  fa: [title: string, author: string, note: string, line?: string];
  de: [title: string, author: string, note: string, line?: string];
};

const BOOKS: Book[] = [
  {
    shelf: "read",
    lang: "en",
    year: "1977",
    stars: 5,
    en: [
      "The Living Mountain",
      "Nan Shepherd",
      "A small book about the Cairngorms that changed how I look at every hill. Read it slowly, one chapter per evening.",
      "Knowing another is endless.",
    ],
    fa: [
      "کوه زنده",
      "نن شپرد",
      "کتابی کوچک درباره کوه‌های کرنگورم که نگاهم به هر تپه‌ای را عوض کرد. آرام بخوانیدش، هر شب یک فصل.",
      "شناختن دیگری بی‌پایان است.",
    ],
    de: [
      "Der lebende Berg",
      "Nan Shepherd",
      "Ein kleines Buch über die Cairngorms, das meinen Blick auf jeden Hügel verändert hat. Lies es langsam, ein Kapitel pro Abend.",
      "Einen anderen kennenzulernen, hört nie auf.",
    ],
  },
  {
    shelf: "read",
    lang: "fa",
    year: "1976",
    stars: 5,
    en: [
      "Hesht Ketab",
      "Sohrab Sepehri",
      "I carry a worn copy on every long walk and read one poem at each rest.",
      "Wash your eyes, and see differently.",
    ],
    fa: [
      "هشت کتاب",
      "سهراب سپهری",
      "یک نسخه کهنه‌اش در هر پیاده‌روی طولانی همراهم است و در هر استراحت یک شعر می‌خوانم.",
      "چشم‌ها را باید شست، جور دیگر باید دید.",
    ],
    de: [
      "Hesht Ketab",
      "Sohrab Sepehri",
      "Ein zerlesenes Exemplar ist auf jeder langen Wanderung dabei, und bei jeder Rast lese ich ein Gedicht.",
      "Wasch dir die Augen und sieh anders.",
    ],
  },
  {
    shelf: "read",
    lang: "en",
    year: "2000",
    stars: 4,
    en: [
      "Wanderlust",
      "Rebecca Solnit",
      "A history of walking. Long, but every chapter has one sentence I underlined.",
    ],
    fa: ["میل به راه", "ربکا سولنیت", "تاریخ راه رفتن. بلند است، ولی هر فصلش جمله‌ای دارد که زیرش خط کشیدم."],
    de: [
      "Wanderlust",
      "Rebecca Solnit",
      "Eine Geschichte des Gehens. Lang, aber in jedem Kapitel steht ein Satz, den ich unterstrichen habe.",
    ],
  },
  {
    shelf: "read",
    lang: "en",
    year: "1977",
    stars: 4,
    en: [
      "A Time of Gifts",
      "Patrick Leigh Fermor",
      "Walking across Europe at eighteen. The writing is pure joy.",
    ],
    fa: ["روزگار هدیه‌ها", "پاتریک لی فرمور", "گذر پیاده از اروپا در هجده‌سالگی. نثرش لذت خالص است."],
    de: [
      "Die Zeit der Gaben",
      "Patrick Leigh Fermor",
      "Mit achtzehn zu Fuß durch Europa. Die Sprache ist reine Freude.",
    ],
  },
  {
    shelf: "read",
    lang: "de",
    year: "2018",
    stars: 3,
    en: [
      "Gehen. Weiter gehen",
      "Erling Kagge",
      "Short and wise. A good gift for friends who do not walk yet.",
    ],
    fa: [
      "راه رفتن، باز هم راه رفتن",
      "ارلینگ کاگه",
      "کوتاه و حکیمانه. هدیه خوبی برای دوستانی که هنوز راه نمی‌روند.",
    ],
    de: [
      "Gehen. Weiter gehen",
      "Erling Kagge",
      "Kurz und klug. Ein gutes Geschenk für Freunde, die noch nicht wandern.",
    ],
  },
  {
    shelf: "read",
    lang: "fa",
    year: "1050",
    stars: 4,
    en: [
      "Safarnameh",
      "Naser Khosrow",
      "A thousand-year-old travel diary that still feels personal. I read it on a long night train.",
    ],
    fa: ["سفرنامه", "ناصرخسرو", "سفرنامه‌ای هزارساله که هنوز شخصی است. در یک قطار شبانه طولانی خواندمش."],
    de: [
      "Safarnameh",
      "Naser Khosrow",
      "Ein tausend Jahre altes Reisetagebuch, das sich immer noch persönlich anfühlt. Ich habe es in einem langen Nachtzug gelesen.",
    ],
  },
  {
    shelf: "reading",
    lang: "en",
    year: "2013",
    en: [
      "Braiding Sweetgrass",
      "Robin Wall Kimmerer",
      "Slow evenings, one chapter at a time. So far: gratitude, moss and a lot of pecans.",
    ],
    fa: [
      "بافتن علف شیرین",
      "رابین وال کیمرر",
      "شب‌های آرام، هر بار یک فصل. تا این‌جا: سپاس، خزه و کلی گردوی پکان.",
    ],
    de: [
      "Geflochtenes Süßgras",
      "Robin Wall Kimmerer",
      "Langsame Abende, immer ein Kapitel. Bisher: Dankbarkeit, Moos und jede Menge Pekannüsse.",
    ],
  },
  {
    shelf: "next",
    lang: "en",
    year: "2019",
    en: ["Underland", "Robert Macfarlane", "Saved for the winter, when walks are short and evenings long."],
    fa: ["زیرزمین", "رابرت مک‌فارلین", "برای زمستان نگهش داشته‌ام، وقتی پیاده‌روی‌ها کوتاه‌اند و شب‌ها بلند."],
    de: [
      "Im Unterland",
      "Robert Macfarlane",
      "Für den Winter aufgehoben, wenn die Wanderungen kurz und die Abende lang sind.",
    ],
  },
];

const SHELVES = {
  en: { read: "Read", reading: "Reading", next: "Next" },
  fa: { read: "خوانده‌ام", reading: "می‌خوانم", next: "بعدی" },
  de: { read: "Gelesen", reading: "Lese ich gerade", next: "Als Nächstes" },
};
const LANGS = {
  en: { en: "EN", fa: "FA", de: "DE" },
  fa: { en: "انگلیسی", fa: "فارسی", de: "آلمانی" },
  de: { en: "EN", fa: "FA", de: "DE" },
};
const YEAR_FA = (y: string) => y.replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)] ?? d);

/** The books of one locale; `notes: false` leaves out the notes (the shorter home shelf). */
export const books = (locale: Lang, notes = true) =>
  BOOKS.map((b) => {
    const [title, author, note, line] = b[locale];
    return {
      title,
      author,
      shelf: SHELVES[locale][b.shelf],
      lang: LANGS[locale][b.lang],
      year: locale === "fa" ? YEAR_FA(b.year) : b.year,
      ...(b.stars && { stars: b.stars }),
      ...(notes && { note }),
      ...(notes && line && { line }),
    };
  });
