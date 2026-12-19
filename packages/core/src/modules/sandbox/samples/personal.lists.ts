import { listRef, type SampleList } from "../sample.js";

// The personal sample's lists, in every language. Pages show them with `list-*` blocks.

/** The `listId` of each list, for the pages' blocks. */
export const LISTS = {
  yearInNumbers: listRef(0),
  walkQuestions: listRef(1),
  myPath: listRef(2),
};

/** In the order of `LISTS`: `listRef(n)` is the n-th list. */
export const PERSONAL_LISTS: SampleList[] = [
  {
    type: "numbers",
    t: {
      en: { name: "This year so far" },
      fa: { name: "امسال تا این‌جا" },
      de: { name: "Das Jahr bis jetzt" },
    },
    entries: [
      {
        t: {
          en: { value: "1,240 km", label: "walked this year" },
          fa: { value: "۱۲۴۰ کیلومتر", label: "پیاده‌روی امسال" },
          de: { value: "1.240 km", label: "dieses Jahr gewandert" },
        },
      },
      {
        t: {
          en: { value: "23", label: "books read" },
          fa: { value: "۲۳", label: "کتاب خوانده‌شده" },
          de: { value: "23", label: "Bücher gelesen" },
        },
      },
      {
        t: {
          en: { value: "48", label: "notes written" },
          fa: { value: "۴۸", label: "یادداشت نوشته‌شده" },
          de: { value: "48", label: "Notizen geschrieben" },
        },
      },
    ],
  },
  {
    type: "questions",
    t: {
      en: { name: "Questions I get" },
      fa: { name: "پرسش‌هایی که از من می‌شود" },
      de: { name: "Was ich oft gefragt werde" },
    },
    entries: [
      {
        t: {
          en: {
            question: "What do easy, medium and hard mean?",
            answer:
              "Easy: good paths, under 400 m of climb a day. Medium: up to 1,000 m and some rough ground. Hard: long days, steep steps or ladders.",
          },
          fa: {
            question: "آسان، متوسط و سخت یعنی چه؟",
            answer:
              "آسان: راه خوب، کمتر از ۴۰۰ متر صعود در روز. متوسط: تا ۱۰۰۰ متر و کمی زمین ناهموار. سخت: روزهای بلند، پله‌های تند یا نردبان.",
          },
          de: {
            question: "Was bedeuten leicht, mittel und schwer?",
            answer:
              "Leicht: gute Wege, unter 400 m Aufstieg am Tag. Mittel: bis 1.000 m und stellenweise holprig. Schwer: lange Tage, steile Stufen oder Leitern.",
          },
        },
      },
      {
        t: {
          en: {
            question: "Can I reach the starts by train?",
            answer:
              "Yes, every walk here starts and ends at a station or a bus stop. I never drive to a walk.",
          },
          fa: {
            question: "می‌شود با قطار به شروع مسیرها رسید؟",
            answer:
              "بله، همه این مسیرها از ایستگاه قطار یا اتوبوس شروع می‌شوند و همان‌جا تمام می‌شوند. من هیچ‌وقت با ماشین به پیاده‌روی نمی‌روم.",
          },
          de: {
            question: "Komme ich mit der Bahn zum Start?",
            answer:
              "Ja, jede Wanderung hier beginnt und endet an einem Bahnhof oder einer Bushaltestelle. Ich fahre nie mit dem Auto zum Wandern.",
          },
        },
      },
    ],
  },
  {
    type: "timeline",
    t: {
      en: { name: "From Isfahan to the Black Forest" },
      fa: { name: "از اصفهان تا جنگل سیاه" },
      de: { name: "Von Isfahan in den Schwarzwald" },
    },
    entries: [
      {
        t: {
          en: {
            when: "1999",
            title: "First summit",
            body: "Kuh-e Soffeh with my father, age nine, with a bag of dried mulberries.",
          },
          fa: { when: "۱۳۷۸", title: "اولین قله", body: "کوه صفه با پدرم، نه‌ساله، با یک کیسه توت خشک." },
          de: {
            when: "1999",
            title: "Der erste Gipfel",
            body: "Der Kuh-e Soffeh mit meinem Vater, neun Jahre alt, mit einer Tüte getrockneter Maulbeeren.",
          },
        },
      },
      {
        t: {
          en: {
            when: "2012",
            title: "Move to Germany",
            body: "Studied translation in Heidelberg. Learned that Germans walk in all weather.",
          },
          fa: {
            when: "۱۳۹۱",
            title: "رفتن به آلمان",
            body: "در هایدلبرگ ترجمه خواندم. فهمیدم آلمانی‌ها در هر هوایی راه می‌روند.",
          },
          de: {
            when: "2012",
            title: "Umzug nach Deutschland",
            body: "Übersetzen studiert in Heidelberg. Gelernt, dass die Deutschen bei jedem Wetter wandern.",
          },
        },
      },
      {
        t: {
          en: {
            when: "2019",
            title: "The Westweg",
            body: "285 km in 12 days. The walk that made me start writing.",
          },
          fa: {
            when: "۱۳۹۸",
            title: "وست‌وگ",
            body: "۲۸۵ کیلومتر در ۱۲ روز. پیاده‌روی‌ای که مرا به نوشتن انداخت.",
          },
          de: {
            when: "2019",
            title: "Der Westweg",
            body: "285 km in 12 Tagen. Die Wanderung, die mich zum Schreiben gebracht hat.",
          },
        },
      },
      {
        t: {
          en: { when: "2023", title: "This site", body: "First note: “Why I always carry two books.”" },
          fa: { when: "۱۴۰۲", title: "این سایت", body: "اولین یادداشت: «چرا همیشه دو کتاب همراه دارم.»" },
          de: {
            when: "2023",
            title: "Diese Seite",
            body: "Die erste Notiz: „Warum ich immer zwei Bücher dabeihabe“.",
          },
        },
      },
      {
        t: {
          en: {
            when: "2026",
            title: "A book of my own",
            body: "Writing a small book of walks, in Persian and German. Slowly.",
          },
          fa: {
            when: "۱۴۰۵",
            title: "کتابی از خودم",
            body: "نوشتن کتابی کوچک از مسیرها، به فارسی و آلمانی. آرام.",
          },
          de: {
            when: "2026",
            title: "Ein eigenes Buch",
            body: "Ich schreibe ein kleines Buch über Wanderungen, auf Persisch und Deutsch. Langsam.",
          },
        },
      },
    ],
  },
];
