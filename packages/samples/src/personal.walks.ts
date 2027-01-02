import type { SamplePage } from "@pagewell/core/sandbox";
import { LISTS } from "./personal.lists.js";
import { PHOTOS } from "./personal.photos.js";
import { walks } from "./personal.walks.list.js";

// Sam's Walks page: drawn map of Germany with pins, km/mi, level filter,
// walk cards, packing checklist with weights, a few questions and the group walks. The walks: personal.walks.list.ts.

const pack = (list: [string, string][]) => list.map(([name, weight]) => ({ name, weight }));

const en: SamplePage["t"]["en"]["blocks"] = [
  {
    type: "hero",
    data: {
      mediaId: PHOTOS.trail.ref,
      heading: "Routes I have walked, and would walk again",
      subheading:
        "From Lake Constance to the Elbe. Honest notes on how hard they are, where to sleep and where the best cake is.",
    },
  },
  { type: "walks", data: { heading: "Six walks in Germany", map: true, items: walks("en") } },
  {
    type: "packing",
    data: {
      heading: "Seven kilos, no more",
      body: "The list I use for three days with guesthouses. Tick things off as you pack; your ticks stay in this browser.",
      items: pack([
        ["Rain jacket", "320 g"],
        ["Paper map and compass", "120 g"],
        ["Two books (one too many)", "640 g"],
        ["Notebook and two pencils", "180 g"],
        ["First aid and blister plasters", "210 g"],
        ["Water bottle, 1 litre", "140 g"],
        ["Warm layer", "380 g"],
      ]),
    },
  },
  {
    type: "chart",
    data: {
      heading: "Kilometres per month",
      intro: "The first half of this year, from my walking notes.",
      kind: "bar",
      series: "Kilometres",
      points: [
        { label: "Jan", values: [62] },
        { label: "Feb", values: [48] },
        { label: "Mar", values: [95] },
        { label: "Apr", values: [130] },
        { label: "May", values: [168] },
        { label: "Jun", values: [210] },
      ],
      source: "My own walking log",
    },
  },
  {
    type: "slider",
    data: {
      fromPosts: false,
      featuredOnly: false,
      count: 2,
      heading: "On the trail",
      slides: [
        { mediaId: PHOTOS.hiker.ref, title: "Above the valley", caption: "Day two, after the long climb" },
        { mediaId: PHOTOS.trail.ref, title: "Through the meadow", caption: "The quiet path below the peaks" },
      ],
    },
  },
  { type: "list-questions", data: { listId: LISTS.walkQuestions } },
  {
    type: "cta",
    data: {
      heading: "Walk with me",
      body: "Twice a year I lead a small group walk for readers: eight people, one easy route and a picnic.",
      link: { label: "Join a group walk", href: "/en/contact/" },
    },
  },
];

const fa: SamplePage["t"]["fa"]["blocks"] = [
  {
    type: "hero",
    data: {
      mediaId: PHOTOS.trail.ref,
      heading: "مسیرهایی که رفته‌ام و دوباره می‌روم",
      subheading: "از دریاچه کنستانس تا رود البه. یادداشت‌های صادقانه درباره سختی، جای خواب و بهترین کیک.",
    },
  },
  { type: "walks", data: { heading: "شش مسیر در آلمان", map: true, items: walks("fa") } },
  {
    type: "packing",
    data: {
      heading: "هفت کیلو، نه بیشتر",
      body: "فهرستی که برای سه روز با مهمان‌خانه استفاده می‌کنم. موقع بستن کوله تیک بزنید؛ تیک‌ها در همین مرورگر می‌مانند.",
      items: pack([
        ["بارانی", "۳۲۰ گرم"],
        ["نقشه کاغذی و قطب‌نما", "۱۲۰ گرم"],
        ["دو کتاب (یکی زیادی)", "۶۴۰ گرم"],
        ["دفترچه و دو مداد", "۱۸۰ گرم"],
        ["کمک‌های اولیه و چسب تاول", "۲۱۰ گرم"],
        ["بطری آب، ۱ لیتر", "۱۴۰ گرم"],
        ["لباس گرم", "۳۸۰ گرم"],
      ]),
    },
  },
  {
    type: "chart",
    data: {
      heading: "کیلومتر در هر ماه",
      intro: "نیمهٔ اول امسال، از یادداشت‌های پیاده‌روی‌ام.",
      kind: "bar",
      series: "کیلومتر",
      points: [
        { label: "ژانویه", values: [62] },
        { label: "فوریه", values: [48] },
        { label: "مارس", values: [95] },
        { label: "آوریل", values: [130] },
        { label: "مه", values: [168] },
        { label: "ژوئن", values: [210] },
      ],
      source: "دفترچهٔ پیاده‌روی خودم",
    },
  },
  {
    type: "slider",
    data: {
      fromPosts: false,
      featuredOnly: false,
      count: 2,
      heading: "در مسیر",
      slides: [
        { mediaId: PHOTOS.hiker.ref, title: "بالای دره", caption: "روز دوم، بعد از سربالایی طولانی" },
        { mediaId: PHOTOS.trail.ref, title: "میان چمنزار", caption: "راه آرام زیر قله‌ها" },
      ],
    },
  },
  { type: "list-questions", data: { listId: LISTS.walkQuestions } },
  {
    type: "cta",
    data: {
      heading: "با من راه بیایید",
      body: "سالی دو بار یک پیاده‌روی گروهی کوچک برای خواننده‌ها برگزار می‌کنم: هشت نفر، یک مسیر آسان و یک پیک‌نیک.",
      link: { label: "ثبت‌نام در پیاده‌روی گروهی", href: "/fa/تماس/" },
    },
  },
];

const de: SamplePage["t"]["de"]["blocks"] = [
  {
    type: "hero",
    data: {
      mediaId: PHOTOS.trail.ref,
      heading: "Routen, die ich gegangen bin und wieder gehen würde",
      subheading:
        "Vom Bodensee bis zur Elbe. Ehrliche Notizen dazu, wie schwer sie sind, wo du schlafen kannst und wo es den besten Kuchen gibt.",
    },
  },
  { type: "walks", data: { heading: "Sechs Wanderungen in Deutschland", map: true, items: walks("de") } },
  {
    type: "packing",
    data: {
      heading: "Sieben Kilo, mehr nicht",
      body: "Meine Liste für drei Tage mit Pensionen. Hak beim Packen ab; deine Häkchen bleiben in diesem Browser.",
      items: pack([
        ["Regenjacke", "320 g"],
        ["Papierkarte und Kompass", "120 g"],
        ["Zwei Bücher (eins zu viel)", "640 g"],
        ["Notizbuch und zwei Bleistifte", "180 g"],
        ["Erste Hilfe und Blasenpflaster", "210 g"],
        ["Wasserflasche, 1 Liter", "140 g"],
        ["Warme Schicht", "380 g"],
      ]),
    },
  },
  {
    type: "chart",
    data: {
      heading: "Kilometer pro Monat",
      intro: "Das erste Halbjahr, aus meinen Wandernotizen.",
      kind: "bar",
      series: "Kilometer",
      points: [
        { label: "Jan.", values: [62] },
        { label: "Feb.", values: [48] },
        { label: "März", values: [95] },
        { label: "Apr.", values: [130] },
        { label: "Mai", values: [168] },
        { label: "Juni", values: [210] },
      ],
      source: "Mein eigenes Wanderbuch",
    },
  },
  {
    type: "slider",
    data: {
      fromPosts: false,
      featuredOnly: false,
      count: 2,
      heading: "Unterwegs",
      slides: [
        { mediaId: PHOTOS.hiker.ref, title: "Über dem Tal", caption: "Tag zwei, nach dem langen Anstieg" },
        { mediaId: PHOTOS.trail.ref, title: "Durch die Wiese", caption: "Der ruhige Pfad unter den Gipfeln" },
      ],
    },
  },
  { type: "list-questions", data: { listId: LISTS.walkQuestions } },
  {
    type: "cta",
    data: {
      heading: "Wandere mit mir",
      body: "Zweimal im Jahr führe ich eine kleine Gruppenwanderung für Leserinnen und Leser: acht Leute, eine leichte Route und ein Picknick.",
      link: { label: "Bei einer Gruppenwanderung mitgehen", href: "/de/kontakt/" },
    },
  },
];

export const PERSONAL_WALKS_PAGE: SamplePage = {
  key: "walks",
  t: {
    en: { title: "Walks", slug: "walks", blocks: en },
    fa: { title: "مسیرها", slug: "مسیرها", blocks: fa },
    de: { title: "Wanderungen", slug: "wanderungen", blocks: de },
  },
};
