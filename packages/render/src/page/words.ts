import type { Locale } from "@pagewell/schemas";
import { PERSONAL_UI } from "./words-personal.js";

// Fixed words of the public site, per language. Owner words come from the sections. Themes get every
// plain word as `{{words.*}}` (`themeWords`).

export type Ui = {
  /** A day without opening hours. */
  closedDay: string;
  /** A request form sent as a contact message: its button and answers. */
  request: { send: string; thanks: string; error: string };
  all: string;
  name: string;
  email: string;
  /** The site's own email in contact details. */
  mail: string;
  msg: string;
  /** A form on a site without a captcha key: it sends nothing. */
  formOff: string;
  explore: string;
  sections: string;
  search: string;
  menu: string;
  skip: string;
  language: string;
  newer: string;
  older: string;
  notFoundTitle: string;
  /** A site without a theme yet. */
  underConstruction: string;
  notFoundText: string;
  home: string;
  share: string;
  moreFrom: string;
  minRead: string;
  by: string;
  allTags: string;
  filterBy: string;
  latest: string;
  topics: string;
  pages: string;
  noPosts: string;
  stories: string;
  searchGo: string;
  searchFor: string;
  noResults: string;
  noResultsText: string;
  searchHint: string;
  send: string;
  address: string;
  phone: string;
  hours: string;
  /** Short day names, Monday first (ISO 1–7). */
  days: readonly [string, string, string, string, string, string, string];
  findUs: string;
  /** The proposal card's states, the copy button, app badges. */
  waiting: string;
  approved: string;
  rejected: string;
  undo: string;
  copy: string;
  copied: string;
  /** The chart: its name for screen readers, the table's opener and the header of a lone value column. */
  chart: { label: string; table: string; value: string };
  /** The slider: the name of the strip for screen readers, and its two buttons. */
  slider: { label: string; prev: string; next: string };
  /** A player of another site: the two Play buttons, and the line under the service's name. */
  embed: { video: string; audio: string; note: string };
  ready: string;
  soon: string;
  popular: string;
  /** The newsletter box's answers. */
  newsletter: { thanks: string; error: string };
};

export const UI: Record<Locale, Ui> = {
  en: {
    closedDay: "closed",
    request: {
      send: "Send request",
      thanks: "Thank you. We will answer by email soon.",
      error: "That did not work. Please check the fields and try again.",
    },
    all: "See all",
    name: "Your name",
    email: "Your email",
    mail: "Email",
    msg: "Your message",
    formOff: "This form is not set up yet. Please use the address or phone instead.",
    explore: "Explore",
    sections: "Sections",
    search: "Search",
    menu: "Menu",
    skip: "Skip to content",
    language: "Language",
    newer: "Newer",
    older: "Older",
    underConstruction: "This website is being built. Please come back soon.",
    notFoundTitle: "Page not found",
    notFoundText: "This page does not exist or was moved.",
    home: "Go to the home page",
    share: "Share",
    moreFrom: "More from",
    minRead: "min read",
    by: "By",
    allTags: "All",
    filterBy: "Filter by tag",
    latest: "Latest",
    topics: "Topics",
    pages: "Pages",
    noPosts: "No stories here yet.",
    stories: "stories",
    searchGo: "Search",
    searchFor: "Results for",
    noResults: "No results",
    noResultsText: "Try another word, or look in one of the sections.",
    searchHint: "Type a word to search the site.",
    send: "Send",
    address: "Address",
    phone: "Phone",
    hours: "Opening hours",
    days: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
    findUs: "Find us",
    waiting: "waiting for you",
    approved: "approved",
    rejected: "rejected",
    undo: "Undo",
    copy: "Copy",
    copied: "Copied",
    chart: { label: "Chart", table: "Show the numbers as a table", value: "Value" },
    slider: { label: "Slides", prev: "Previous slide", next: "Next slide" },
    embed: { video: "Play the video", audio: "Play", note: "Plays here, on this page, after you tap." },
    ready: "ready",
    soon: "soon",
    popular: "Most popular",
    newsletter: {
      thanks: "Thank you. You are on the list.",
      error: "That did not work. Check the address and try again.",
    },
  },
  fa: {
    closedDay: "تعطیل",
    request: {
      send: "فرستادن درخواست",
      thanks: "ممنون. به‌زودی با ایمیل جواب می‌دهیم.",
      error: "نشد. لطفاً فیلدها را بررسی کنید و دوباره بفرستید.",
    },
    all: "همه",
    name: "نام شما",
    email: "ایمیل شما",
    mail: "ایمیل",
    msg: "پیام شما",
    formOff: "این فرم هنوز راه‌اندازی نشده است. لطفاً از نشانی یا تلفن استفاده کنید.",
    explore: "بخش‌ها",
    sections: "بخش‌ها",
    search: "جستجو",
    menu: "منو",
    skip: "رفتن به محتوا",
    language: "زبان",
    newer: "جدیدتر",
    older: "قدیمی‌تر",
    underConstruction: "این وب‌سایت در حال ساخت است. لطفاً به‌زودی سر بزنید.",
    notFoundTitle: "صفحه پیدا نشد",
    notFoundText: "این صفحه وجود ندارد یا جابه‌جا شده است.",
    home: "رفتن به صفحه اصلی",
    share: "اشتراک‌گذاری",
    moreFrom: "بیشتر از",
    minRead: "دقیقه مطالعه",
    by: "نوشته",
    allTags: "همه",
    filterBy: "فیلتر با برچسب",
    latest: "تازه‌ترین",
    topics: "موضوع‌ها",
    pages: "صفحه‌ها",
    noPosts: "هنوز مطلبی نیست.",
    stories: "مطلب",
    searchGo: "جستجو",
    searchFor: "نتیجه‌ها برای",
    noResults: "نتیجه‌ای نیست",
    noResultsText: "کلمه دیگری امتحان کنید یا در بخش‌ها بگردید.",
    searchHint: "یک کلمه بنویسید تا در سایت جستجو شود.",
    send: "ارسال",
    address: "نشانی",
    phone: "تلفن",
    hours: "ساعت کار",
    days: ["دوشنبه", "سه‌شنبه", "چهارشنبه", "پنجشنبه", "جمعه", "شنبه", "یکشنبه"],
    findUs: "نشانی",
    waiting: "منتظر شما",
    approved: "تأیید شد",
    rejected: "رد شد",
    undo: "برگرداندن",
    copy: "کپی",
    copied: "کپی شد",
    chart: { label: "نمودار", table: "نمایش عددها در جدول", value: "مقدار" },
    slider: { label: "اسلایدها", prev: "اسلاید قبلی", next: "اسلاید بعدی" },
    embed: { video: "پخش ویدیو", audio: "پخش", note: "بعد از لمس، همین‌جا در همین صفحه پخش می‌شود." },
    ready: "آماده",
    soon: "به‌زودی",
    popular: "محبوب‌ترین",
    newsletter: { thanks: "ممنون. نشانی شما ثبت شد.", error: "نشد. نشانی را بررسی کنید و دوباره بفرستید." },
  },
  de: {
    closedDay: "geschlossen",
    request: {
      send: "Anfrage senden",
      thanks: "Vielen Dank. Wir antworten bald per E-Mail.",
      error: "Das hat nicht geklappt. Bitte prüfen Sie die Felder und versuchen Sie es noch einmal.",
    },
    all: "Alle ansehen",
    name: "Ihr Name",
    email: "Ihre E-Mail-Adresse",
    mail: "E-Mail",
    msg: "Ihre Nachricht",
    formOff: "Dieses Formular ist noch nicht eingerichtet. Bitte nutzen Sie die Adresse oder das Telefon.",
    explore: "Entdecken",
    sections: "Rubriken",
    search: "Suche",
    menu: "Menü",
    skip: "Zum Inhalt springen",
    language: "Sprache",
    newer: "Neuer",
    older: "Älter",
    underConstruction: "Diese Website wird gerade gebaut. Bitte schauen Sie bald wieder vorbei.",
    notFoundTitle: "Seite nicht gefunden",
    notFoundText: "Diese Seite gibt es nicht oder sie wurde verschoben.",
    home: "Zur Startseite",
    share: "Teilen",
    moreFrom: "Mehr aus",
    minRead: "Min. Lesezeit",
    by: "Von",
    allTags: "Alle",
    filterBy: "Nach Schlagwort filtern",
    latest: "Neueste",
    topics: "Themen",
    pages: "Seiten",
    noPosts: "Hier gibt es noch keine Beiträge.",
    stories: "Beiträge",
    searchGo: "Suchen",
    searchFor: "Ergebnisse für",
    noResults: "Keine Ergebnisse",
    noResultsText: "Versuchen Sie ein anderes Wort oder sehen Sie in den Rubriken nach.",
    searchHint: "Geben Sie ein Wort ein, um die Website zu durchsuchen.",
    send: "Senden",
    address: "Adresse",
    phone: "Telefon",
    hours: "Öffnungszeiten",
    days: ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"],
    findUs: "So finden Sie uns",
    waiting: "wartet auf Sie",
    approved: "freigegeben",
    rejected: "abgelehnt",
    undo: "Rückgängig",
    copy: "Kopieren",
    copied: "Kopiert",
    chart: { label: "Diagramm", table: "Zahlen als Tabelle zeigen", value: "Wert" },
    slider: { label: "Bilderfolge", prev: "Vorheriges Bild", next: "Nächstes Bild" },
    embed: {
      video: "Video abspielen",
      audio: "Abspielen",
      note: "Startet nach dem Antippen hier auf dieser Seite.",
    },
    ready: "fertig",
    soon: "bald",
    popular: "Am beliebtesten",
    newsletter: {
      thanks: "Vielen Dank. Sie stehen auf der Liste.",
      error: "Das hat nicht geklappt. Prüfen Sie die Adresse und versuchen Sie es noch einmal.",
    },
  },
};

/** The plain words of one language, for themes: the personal sections' first, the site's win. */
export const themeWords = (locale: Locale): Record<string, string> =>
  Object.fromEntries(
    Object.entries({ ...PERSONAL_UI[locale], ...UI[locale] }).filter(
      (e): e is [string, string] => typeof e[1] === "string",
    ),
  );
