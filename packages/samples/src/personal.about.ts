import type { SamplePage } from "@pagewell/core/sandbox";
import { doc } from "./parts.js";
import { ABOUT_DE } from "./personal.about.de.js";
import { LISTS } from "./personal.lists.js";
import { PHOTOS } from "./personal.photos.js";

// Sam's About page: intro with photo, why I write, my path, what I use,
// elsewhere, recent notes by month and a call to write. German: personal.about.de.ts.

const card = (title: string, body: string) => ({ title, body });

const en: SamplePage["t"]["en"]["blocks"] = [
  {
    type: "hero",
    data: {
      mediaId: PHOTOS.hiker.ref,
      heading: "Hi, I’m Sam.",
      subheading: "Walker, reader and part-time librarian, living at the edge of the Black Forest.",
    },
  },
  {
    type: "text-image",
    data: {
      mediaId: PHOTOS.desk.ref,
      heading: "Walking is how I think. Writing is how I remember.",
      body: doc(
        "I grew up in a small town by the sea, walking the coast path with my grandmother on Sundays. Today I live near the Black Forest, and I work three days a week in a library.",
        "The other days I walk, read and write. This site is my notebook: routes, small stories from the trail and the books I carried.",
        "* Near the Black Forest | Librarian, three days a week | Walking since 2005 | Slow reader",
      ),
      imageSide: "end",
    },
  },
  {
    type: "cards",
    data: {
      heading: "Why I write",
      cards: [
        card("To slow down", "A walk at four kilometres an hour shows you things a train never will."),
        card("To share routes", "Honest notes, so you know if a walk is right for you before you go."),
        card("To read more", "Writing about books makes me finish them, and read them better."),
      ],
    },
  },
  { type: "list-timeline", data: { listId: LISTS.myPath } },
  {
    type: "side-text",
    data: {
      heading: "What I use",
      body: doc(
        "* Boots: the same pair since 2021, resoled twice | Maps: paper first, an app as backup | Notebook: A6, squared, always pencil | Camera: just my phone | This site: Pagewell, with my own AI writing first drafts of the route facts. I write the rest.",
      ),
    },
  },
  {
    type: "side-text",
    data: {
      heading: "Elsewhere",
      body: doc(
        "* “Slow miles”, interview in a local newspaper, 2025 | “Books in the backpack”, a walking podcast, episode 48 | “Ten walks in the Black Forest”, guest article in a walking magazine",
      ),
    },
  },
  {
    type: "notes-list",
    data: {
      heading: "Notes, month by month",
      items: [
        {
          date: "2026-11-16",
          title: "What I pack for a three-day walk",
          text: "Seven kilos, one paper map, two books (one is always too many).",
          tags: "gear\nlists",
          link: { label: "Read", href: "/en/packing-three-day-walk/" },
        },
        {
          date: "2026-11-09",
          title: "Three days on the Lake Constance path",
          text: "Orchards, ferries and too much cake, stage by stage.",
          tags: "walks\nLake Constance",
          link: { label: "Read", href: "/en/three-days-lake-constance/" },
        },
        {
          date: "2026-11-02",
          title: "Rain on the Feldberg",
          text: "We turned back 200 metres before the top. It was the best decision of the year.",
          tags: "walks\nBlack Forest",
          link: { label: "Read", href: "/en/rain-on-the-feldberg/" },
        },
        {
          date: "2026-10-19",
          title: "Five books that made me want to walk",
          text: "From Nan Shepherd to Sohrab Sepehri, with one surprise.",
          tags: "books\nlists",
          link: { label: "Read", href: "/en/five-books-walking/" },
        },
      ],
    },
  },
  {
    type: "cta",
    data: {
      heading: "Let’s walk together",
      body: "I answer every letter, slowly. I also lead two small group walks a year for readers.",
      link: { label: "Write to me", href: "/en/contact/" },
    },
  },
];

const fa: SamplePage["t"]["fa"]["blocks"] = [
  {
    type: "hero",
    data: {
      mediaId: PHOTOS.hiker.ref,
      heading: "سلام، من سام هستم.",
      subheading: "اهل پیاده‌روی، کتاب‌خوان و کتابدار پاره‌وقت، ساکن لبه جنگل سیاه.",
    },
  },
  {
    type: "text-image",
    data: {
      mediaId: PHOTOS.desk.ref,
      heading: "راه رفتن شیوه فکر کردن من است. نوشتن شیوه به یاد آوردنم.",
      body: doc(
        "در شهری کوچک کنار دریا بزرگ شدم و یکشنبه‌ها با مادربزرگم در راه ساحلی قدم می‌زدم. امروز نزدیک جنگل سیاه زندگی می‌کنم و سه روز در هفته در یک کتابخانه کار می‌کنم.",
        "روزهای دیگر راه می‌روم، می‌خوانم و می‌نویسم. این سایت دفترچه من است: مسیرها، داستان‌های کوچک از راه و کتاب‌هایی که همراهم بود.",
        "* نزدیک جنگل سیاه | کتابدار، سه روز در هفته | اهل پیاده‌روی از ۱۳۸۴ | آهسته‌خوان",
      ),
      imageSide: "end",
    },
  },
  {
    type: "cards",
    data: {
      heading: "چرا می‌نویسم",
      cards: [
        card(
          "برای آهسته شدن",
          "پیاده‌روی با سرعت چهار کیلومتر در ساعت چیزهایی نشانتان می‌دهد که قطار هرگز نمی‌دهد.",
        ),
        card("برای قسمت کردن مسیرها", "یادداشت‌های صادقانه، تا پیش از رفتن بدانید مسیر مناسب شماست یا نه."),
        card("برای بیشتر خواندن", "نوشتن درباره کتاب‌ها باعث می‌شود تمامشان کنم و بهتر بخوانمشان."),
      ],
    },
  },
  { type: "list-timeline", data: { listId: LISTS.myPath } },
  {
    type: "side-text",
    data: {
      heading: "چه چیزهایی استفاده می‌کنم",
      body: doc(
        "* کفش: همان جفت از ۱۴۰۰، دو بار کف‌زده | نقشه: اول کاغذ، اپ برای احتیاط | دفترچه: A6 شطرنجی، همیشه با مداد | دوربین: فقط گوشی‌ام | این سایت: پیج‌ول، با هوش مصنوعی خودم که پیش‌نویس اطلاعات مسیر را می‌نویسد. بقیه را خودم می‌نویسم.",
      ),
    },
  },
  {
    type: "side-text",
    data: {
      heading: "جاهای دیگر",
      body: doc(
        "* «شاعر در وست‌وگ»، گفتگو با یک روزنامهٔ محلی، ۱۴۰۴ | «راه رفتن به دو زبان»، پادکست «در راه»، قسمت ۴۸ | «ده مسیر نزدیک فرایبورگ»، مقاله مهمان در یک مجله پیاده‌روی",
      ),
    },
  },
  {
    type: "notes-list",
    data: {
      heading: "یادداشت‌ها، ماه به ماه",
      items: [
        {
          date: "2026-11-16",
          title: "برای پیاده‌روی سه‌روزه چه برمی‌دارم",
          text: "هفت کیلو، یک نقشه کاغذی، دو کتاب (یکی همیشه زیادی است).",
          tags: "وسایل\nفهرست",
          link: { label: "خواندن", href: "/fa/وسایل-پیاده-روی-سه-روزه/" },
        },
        {
          date: "2026-11-09",
          title: "سه روز در مسیر دریاچه کنستانس",
          text: "باغ‌های میوه، کشتی‌ها و کیک زیادی، مرحله به مرحله.",
          tags: "مسیرها\nدریاچه کنستانس",
          link: { label: "خواندن", href: "/fa/سه-روز-دریاچه-کنستانس/" },
        },
        {
          date: "2026-11-02",
          title: "باران روی فلدبرگ",
          text: "۲۰۰ متر مانده به قله برگشتیم. بهترین تصمیم امسال بود.",
          tags: "مسیرها\nجنگل سیاه",
          link: { label: "خواندن", href: "/fa/باران-روی-فلدبرگ/" },
        },
        {
          date: "2026-10-19",
          title: "پنج کتابی که مرا به راه رفتن انداخت",
          text: "از نن شپرد تا سهراب سپهری، با یک غافلگیری.",
          tags: "کتاب‌ها\nفهرست",
          link: { label: "خواندن", href: "/fa/پنج-کتاب-راه-رفتن/" },
        },
      ],
    },
  },
  {
    type: "cta",
    data: {
      heading: "بیایید با هم راه برویم",
      body: "به همه نامه‌ها جواب می‌دهم، آرام. سالی دو بار هم پیاده‌روی گروهی کوچکی برای خواننده‌ها برگزار می‌کنم.",
      link: { label: "برایم بنویسید", href: "/fa/تماس/" },
    },
  },
];

export const PERSONAL_ABOUT_PAGE: SamplePage = {
  key: "about",
  t: {
    en: { title: "About me", slug: "about", blocks: en },
    fa: { title: "درباره من", slug: "درباره-من", blocks: fa },
    de: { title: "Über mich", slug: "ueber-mich", blocks: ABOUT_DE },
  },
};
