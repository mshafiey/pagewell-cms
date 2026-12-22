import type { SamplePage } from "@pagewell/core/sandbox";
import { LISTS } from "./company.lists.js";
import { PHOTOS } from "./company.photos.js";

// Orbita's home page: banner, features, quote, posts, call to action and contact.

export const HOME_EN = [
  {
    type: "hero",
    data: {
      mediaId: PHOTOS.designer.ref,
      heading: "Your AI runs the busywork. You keep the last word.",
      subheading:
        "Connect your own AI, Claude, ChatGPT or Gemini, to your website. It learns what your site can do and how your brand speaks, then prepares posts, pages and designs as drafts. You approve.",
      cta: { label: "Start free", href: "/en/contact/" },
    },
  },
  { type: "list-numbers", data: { listId: LISTS.homeNumbers, hideTitle: true } },
  {
    type: "services",
    data: {
      heading: "An assistant that knows your business",
      items: [
        {
          icon: "work",
          title: "Bring your own AI",
          body: "Connect Claude, ChatGPT or Gemini in one step. Your AI account, your choice.",
        },
        {
          icon: "news",
          title: "Learns your business and voice",
          body: "A business profile and a brand voice, so every draft sounds like you.",
        },
        {
          icon: "health",
          title: "Drafts only. You approve.",
          body: "The AI never publishes, deletes or changes settings. You see each proposal and decide.",
        },
        {
          icon: "leaf",
          title: "Apps teach it new skills",
          body: "Turn on a shop, booking or newsletter app and your AI learns its tools, as far as your role allows.",
        },
      ],
    },
  },
  { type: "list-steps", data: { listId: LISTS.howItWorks } },
  {
    type: "photo-quote",
    data: {
      mediaId: PHOTOS.teamwork.ref,
      quote:
        "I tell Claude what changed in the shop. Ten minutes later the post, the menu page and a new banner are waiting for me. I just press Approve.",
      author: "Lena Fischer",
      role: "Owner, Harbour Café",
    },
  },
  { type: "latest-posts", data: { heading: "From the blog", count: 3 } },
  {
    type: "cta",
    data: {
      heading: "See what your AI would prepare",
      body: "Send us your current website. We build a free demo site and show the first three drafts your AI would suggest.",
      link: { label: "Build my demo", href: "/en/contact/" },
    },
  },
  {
    type: "contact",
    data: {
      heading: "Talk to a person",
      intro: "Every message is read and answered by someone on our team, usually within one working day.",
      address: "Example Street 12, 10115 Berlin",
      phone: "+49 30 555 0199",
      email: "hello@orbita.example",
      showMap: false,
    },
  },
] satisfies SamplePage["t"]["en"]["blocks"];

export const HOME_FA = [
  {
    type: "hero",
    data: {
      mediaId: PHOTOS.designer.ref,
      heading: "کارهای تکراری با هوش مصنوعی شما. تصمیم آخر با خودتان.",
      subheading:
        "هوش مصنوعی خودتان، Claude، ChatGPT یا Gemini، را به سایتتان وصل کنید. یاد می‌گیرد سایت شما چه کارهایی می‌کند و برندتان چطور حرف می‌زند، بعد پست و صفحه و طراحی را به‌صورت پیش‌نویس آماده می‌کند. شما تأیید می‌کنید.",
      cta: { label: "شروع رایگان", href: "/fa/تماس/" },
    },
  },
  { type: "list-numbers", data: { listId: LISTS.homeNumbers, hideTitle: true } },
  {
    type: "services",
    data: {
      heading: "دستیاری که کسب‌وکار شما را می‌شناسد",
      items: [
        {
          icon: "work",
          title: "هوش مصنوعی خودتان",
          body: "Claude، ChatGPT یا Gemini را در یک قدم وصل کنید. حساب خودتان، انتخاب خودتان.",
        },
        {
          icon: "news",
          title: "کسب‌وکار و لحن شما را یاد می‌گیرد",
          body: "یک پروفایل کسب‌وکار و یک لحن برند، تا هر پیش‌نویس شبیه خودتان باشد.",
        },
        {
          icon: "health",
          title: "فقط پیش‌نویس. شما تأیید می‌کنید.",
          body: "هوش مصنوعی هرگز منتشر یا حذف نمی‌کند و تنظیمات را تغییر نمی‌دهد. هر پیشنهاد را می‌بینید و تصمیم می‌گیرید.",
        },
        {
          icon: "leaf",
          title: "اپ‌ها مهارت تازه یاد می‌دهند",
          body: "اپ فروشگاه، رزرو یا خبرنامه را روشن کنید تا هوش مصنوعی ابزارهایش را یاد بگیرد، به اندازه‌ای که نقش شما اجازه می‌دهد.",
        },
      ],
    },
  },
  { type: "list-steps", data: { listId: LISTS.howItWorks } },
  {
    type: "photo-quote",
    data: {
      mediaId: PHOTOS.teamwork.ref,
      quote:
        "به Claude می‌گویم در مغازه چه تغییری داده‌ایم. ده دقیقه بعد پست، صفحه منو و یک بنر تازه منتظر من است. فقط تأیید را می‌زنم.",
      author: "لنا فیشر",
      role: "صاحب کافه بندر",
    },
  },
  { type: "latest-posts", data: { heading: "تازه‌های وبلاگ", count: 3 } },
  {
    type: "cta",
    data: {
      heading: "ببینید هوش مصنوعی‌تان چه آماده می‌کند",
      body: "نشانی سایت فعلی‌تان را بفرستید. یک سایت نمونه رایگان می‌سازیم و سه پیش‌نویس اولی را که هوش مصنوعی‌تان پیشنهاد می‌دهد نشان می‌دهیم.",
      link: { label: "ساخت دموی من", href: "/fa/تماس/" },
    },
  },
  {
    type: "contact",
    data: {
      heading: "با یک آدم صحبت کنید",
      intro: "هر پیامی را یکی از اعضای تیم می‌خواند و جواب می‌دهد، معمولاً در یک روز کاری.",
      address: "برلین، خیابان نمونه، پلاک ۱۲",
      phone: "+49 30 555 0199",
      email: "hello@orbita.example",
      showMap: false,
    },
  },
] satisfies SamplePage["t"]["fa"]["blocks"];
