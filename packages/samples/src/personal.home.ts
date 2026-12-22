import type { SamplePage } from "@pagewell/core/sandbox";
import { books } from "./personal.books.list.js";
import { LISTS } from "./personal.lists.js";
import { PHOTOS } from "./personal.photos.js";

// Sam's home page: hero, walking next and reading now, the year in numbers,
// latest notes, walk of the month with its height profile, the bookshelf and the Sunday letter.
// All locales keep the same blocks in the same order.

/** Lake Constance path, Überlingen to Kressbronn: lake level 395 m, highest point 520 m above Birnau. */
const HEIGHTS = "400, 430, 480, 520, 470, 420, 400, 405, 398, 402, 396, 400";

const en: SamplePage["t"]["en"]["blocks"] = [
  {
    type: "hero",
    data: {
      mediaId: PHOTOS.hiker.ref,
      heading: "Long walks and good books.",
      subheading:
        "Hello, I’m Sam. I walk, I read, I write it down: routes through Germany, small stories from the trail and the books I carried.",
      cta: { label: "Read the notes", href: "/en/category/walks/" },
    },
  },
  {
    type: "now",
    data: {
      heading: "Right now",
      items: [
        {
          label: "Walking next",
          title: "Westweg, stage 4",
          meta: "Saturday · Forbach to Alexanderschanze · 21 km",
          link: { label: "See the walks", href: "/en/walks/" },
        },
        {
          label: "Reading now",
          title: "Braiding Sweetgrass, Robin Wall Kimmerer",
          meta: "page 240 of 390",
          progress: 62,
          link: { label: "See the shelf", href: "/en/books/" },
        },
      ],
    },
  },
  { type: "list-numbers", data: { listId: LISTS.yearInNumbers } },
  { type: "latest-posts", data: { heading: "Latest notes", count: 4 } },
  {
    type: "walk",
    data: {
      kicker: "Walk of the month",
      heading: "Three days on the Lake Constance path",
      body: "Flat, gentle and full of orchards. Good for a first multi-day walk, with a train station or a bus stop at the end of every stage.",
      mediaId: PHOTOS.trail.ref,
      km: 62,
      climb: 360,
      time: "3 days",
      heights: HEIGHTS,
      profile: "Height profile · highest point 520 m",
      link: { label: "See the route and notes", href: "/en/three-days-lake-constance/" },
    },
  },
  { type: "books", data: { heading: "What I read on the way", items: books("en", false) } },
  {
    type: "newsletter",
    data: {
      heading: "The Sunday letter",
      body: "Every other Sunday: one new note, one book, one photo I liked. No ads, ever. 1,840 readers.",
      button: "Send it to me",
    },
  },
];

const fa: SamplePage["t"]["fa"]["blocks"] = [
  {
    type: "hero",
    data: {
      mediaId: PHOTOS.hiker.ref,
      heading: "پیاده‌روی‌های طولانی و کتاب‌های خوب.",
      subheading:
        "سلام، من سام هستم. راه می‌روم، می‌خوانم و می‌نویسم: مسیرهایی در آلمان، داستان‌های کوچک از راه و کتاب‌هایی که همراهم بود.",
      cta: { label: "خواندن یادداشت‌ها", href: "/fa/category/مسیرها/" },
    },
  },
  {
    type: "now",
    data: {
      heading: "همین حالا",
      items: [
        {
          label: "مسیر بعدی",
          title: "وست‌وگ، مرحله ۴",
          meta: "شنبه · فورباخ تا الکساندرشانتسه · ۲۱ کیلومتر",
          link: { label: "دیدن مسیرها", href: "/fa/مسیرها/" },
        },
        {
          label: "در حال خواندن",
          title: "بافتن علف شیرین، رابین وال کیمرر",
          meta: "صفحه ۲۴۰ از ۳۹۰",
          progress: 62,
          link: { label: "دیدن قفسه", href: "/fa/کتاب-ها/" },
        },
      ],
    },
  },
  { type: "list-numbers", data: { listId: LISTS.yearInNumbers } },
  { type: "latest-posts", data: { heading: "آخرین یادداشت‌ها", count: 4 } },
  {
    type: "walk",
    data: {
      kicker: "مسیر ماه",
      heading: "سه روز در مسیر دریاچه کنستانس",
      body: "هموار، آرام و پر از باغ میوه. برای اولین پیاده‌روی چندروزه خوب است و آخر هر مرحله ایستگاه قطار یا اتوبوس دارد.",
      mediaId: PHOTOS.trail.ref,
      km: 62,
      climb: 360,
      time: "۳ روز",
      heights: HEIGHTS,
      profile: "نمودار ارتفاع · بلندترین نقطه ۵۲۰ متر",
      link: { label: "دیدن مسیر و یادداشت‌ها", href: "/fa/سه-روز-دریاچه-کنستانس/" },
    },
  },
  { type: "books", data: { heading: "آنچه در راه خواندم", items: books("fa", false) } },
  {
    type: "newsletter",
    data: {
      heading: "نامه یکشنبه",
      body: "یکشنبه در میان: یک یادداشت تازه، یک کتاب و یک عکس که دوستش داشتم. هرگز تبلیغ ندارد. ۱۸۴۰ خواننده.",
      button: "برایم بفرست",
    },
  },
];

const de: SamplePage["t"]["de"]["blocks"] = [
  {
    type: "hero",
    data: {
      mediaId: PHOTOS.hiker.ref,
      heading: "Lange Wanderungen und gute Bücher.",
      subheading:
        "Hallo, ich bin Sam. Ich wandere, ich lese, ich schreibe es auf: Routen durch Deutschland, kleine Geschichten von unterwegs und die Bücher, die ich dabeihatte.",
      cta: { label: "Notizen lesen", href: "/de/category/wandern/" },
    },
  },
  {
    type: "now",
    data: {
      heading: "Gerade jetzt",
      items: [
        {
          label: "Nächste Wanderung",
          title: "Westweg, Etappe 4",
          meta: "Samstag · Forbach bis Alexanderschanze · 21 km",
          link: { label: "Zu den Wanderungen", href: "/de/wanderungen/" },
        },
        {
          label: "Lese ich gerade",
          title: "Geflochtenes Süßgras, Robin Wall Kimmerer",
          meta: "Seite 240 von 390",
          progress: 62,
          link: { label: "Zum Bücherregal", href: "/de/buecher/" },
        },
      ],
    },
  },
  { type: "list-numbers", data: { listId: LISTS.yearInNumbers } },
  { type: "latest-posts", data: { heading: "Neueste Notizen", count: 4 } },
  {
    type: "walk",
    data: {
      kicker: "Wanderung des Monats",
      heading: "Drei Tage auf dem Bodensee-Rundweg",
      body: "Flach, sanft und voller Obstwiesen. Gut für die erste Mehrtagestour, mit einem Bahnhof oder einer Bushaltestelle am Ende jeder Etappe.",
      mediaId: PHOTOS.trail.ref,
      km: 62,
      climb: 360,
      time: "3 Tage",
      heights: HEIGHTS,
      profile: "Höhenprofil · höchster Punkt 520 m",
      link: { label: "Route und Notizen ansehen", href: "/de/drei-tage-am-bodensee/" },
    },
  },
  { type: "books", data: { heading: "Was ich unterwegs gelesen habe", items: books("de", false) } },
  {
    type: "newsletter",
    data: {
      heading: "Der Sonntagsbrief",
      body: "Jeden zweiten Sonntag: eine neue Notiz, ein Buch, ein Foto, das mir gefallen hat. Nie Werbung. 1.840 Leserinnen und Leser.",
      button: "Schick ihn mir",
    },
  },
];

export const PERSONAL_HOME_PAGE: SamplePage = {
  key: "home",
  home: true,
  t: {
    en: { title: "Home", slug: "home", blocks: en },
    fa: { title: "خانه", slug: "خانه", blocks: fa },
    de: { title: "Startseite", slug: "startseite", blocks: de },
  },
};
