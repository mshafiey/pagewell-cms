import type { SamplePage } from "@pagewell/core/sandbox";
import { LISTS } from "./company.lists.js";
import { ABOUT_DE } from "./company.pages.about.de.js";
import { card } from "./company.pages.features.js";
import { film, job, mosaic } from "./company.pages.parts.js";
import { PHOTOS } from "./company.photos.js";
import { doc } from "./parts.js";

// Orbita's About page: photo mosaic, story, numbers, values, team of 8, timeline, jobs, office.

const en: SamplePage["t"]["en"]["blocks"] = [
  {
    type: "hero",
    data: {
      heading: "We build the website platform we wanted for our parents' shops.",
      subheading:
        "Orbita is a small team in Berlin. We believe AI should do the busywork of running a website, and people should always have the last word.",
    },
  },
  { type: "mosaic", data: { heading: "Our office", ...mosaic } },
  { type: "embed", data: { heading: "A film we like", ...film } },
  {
    type: "side-text",
    data: {
      heading: "It started with a bakery",
      body: doc(
        "In 2023 our friend Hannah asked us to “just update the opening hours” on her bakery website. It took a developer, two emails and a week.",
        "At the same time she was already asking ChatGPT to write her posts. The AI could write. It just had no safe way to reach her website.",
        "So we built one: a website that tells your own AI exactly what it may do, keeps everything as a draft, and waits for you. Hannah now approves her week's posts on Sunday, in five minutes.",
      ),
    },
  },
  { type: "list-numbers", data: { listId: LISTS.aboutNumbers, hideTitle: true } },
  {
    type: "cards",
    data: {
      heading: "Three promises we build into every feature",
      cards: [
        card(
          "People decide",
          "AI prepares, a person approves. We will never ship a feature that lets AI publish on its own.",
        ),
        card(
          "Your data stays yours",
          "Your site runs on your own Cloudflare account. We can't see it unless you invite us.",
        ),
        card(
          "Small is beautiful",
          "Free plan first, simple screens, plain words. If our parents can't use it, it isn't done.",
        ),
      ],
    },
  },
  { type: "list-people", data: { listId: LISTS.team } },
  { type: "list-timeline", data: { listId: LISTS.story } },
  {
    type: "jobs",
    data: {
      heading: "Want to build this with us?",
      intro: "We hire slowly and remote-friendly in Europe. Persian or German is a plus.",
      items: [
        job("Senior TypeScript engineer", "remote · EU · full time", "/en/contact/", "Apply"),
        job("Customer success (Persian)", "Berlin or remote · part time", "/en/contact/", "Apply"),
        job("Product designer", "Berlin · full time", "/en/contact/", "Apply"),
      ],
    },
  },
  {
    type: "text-image",
    data: {
      mediaId: PHOTOS.openSign.ref,
      heading: "Come by on a Friday",
      body: doc(
        "Example Street 12, Berlin. Our door is open for coffee every Friday afternoon. Bring your laptop and your questions.",
      ),
      imageSide: "end",
    },
  },
];

const fa: SamplePage["t"]["fa"]["blocks"] = [
  {
    type: "hero",
    data: {
      heading: "ما پلتفرم سایتی را می‌سازیم که برای مغازه پدر و مادرهایمان می‌خواستیم.",
      subheading:
        "اوربیتا تیمی کوچک در برلین است. باور داریم هوش مصنوعی باید کارهای تکراری اداره سایت را انجام دهد و تصمیم آخر همیشه با آدم‌ها باشد.",
    },
  },
  { type: "mosaic", data: { heading: "دفتر ما", ...mosaic } },
  { type: "embed", data: { heading: "فیلمی که دوست داریم", ...film } },
  {
    type: "side-text",
    data: {
      heading: "با یک نانوایی شروع شد",
      body: doc(
        "در سال ۲۰۲۳ دوستمان هانا از ما خواست ساعت کاری سایت نانوایی‌اش را «فقط به‌روز کنیم». یک برنامه‌نویس، دو ایمیل و یک هفته وقت گرفت.",
        "همان موقع او از ChatGPT می‌خواست پست‌هایش را بنویسد. هوش مصنوعی می‌توانست بنویسد، فقط راه امنی برای رسیدن به سایتش نداشت.",
        "پس یکی ساختیم: سایتی که دقیقاً به هوش مصنوعی خودتان می‌گوید چه کاری اجازه دارد، همه‌چیز را پیش‌نویس نگه می‌دارد و منتظر شما می‌ماند. هانا حالا یکشنبه‌ها در پنج دقیقه پست‌های هفته‌اش را تأیید می‌کند.",
      ),
    },
  },
  { type: "list-numbers", data: { listId: LISTS.aboutNumbers, hideTitle: true } },
  {
    type: "cards",
    data: {
      heading: "سه قولی که در هر امکان می‌گذاریم",
      cards: [
        card(
          "آدم‌ها تصمیم می‌گیرند",
          "هوش مصنوعی آماده می‌کند، آدم تأیید می‌کند. هرگز امکانی نمی‌سازیم که هوش مصنوعی خودش منتشر کند.",
        ),
        card(
          "داده شما مال خودتان است",
          "سایت شما روی حساب کلادفلر خودتان اجرا می‌شود. بدون دعوت شما آن را نمی‌بینیم.",
        ),
        card(
          "کوچک زیباست",
          "اول پلن رایگان، صفحه‌های ساده، کلمه‌های روشن. اگر پدر و مادرمان نتوانند از آن استفاده کنند، کار تمام نشده است.",
        ),
      ],
    },
  },
  { type: "list-people", data: { listId: LISTS.team } },
  { type: "list-timeline", data: { listId: LISTS.story } },
  {
    type: "jobs",
    data: {
      heading: "می‌خواهید با ما بسازید؟",
      intro: "آهسته و با امکان دورکاری در اروپا استخدام می‌کنیم. دانستن فارسی یا آلمانی امتیاز است.",
      items: [
        job("مهندس ارشد تایپ‌اسکریپت", "دورکاری · اروپا · تمام‌وقت", "/fa/تماس/", "درخواست"),
        job("موفقیت مشتری (فارسی)", "برلین یا دورکاری · پاره‌وقت", "/fa/تماس/", "درخواست"),
        job("طراح محصول", "برلین · تمام‌وقت", "/fa/تماس/", "درخواست"),
      ],
    },
  },
  {
    type: "text-image",
    data: {
      mediaId: PHOTOS.openSign.ref,
      heading: "جمعه‌ها سر بزنید",
      body: doc(
        "برلین، خیابان نمونه، پلاک ۱۲. جمعه‌ها بعدازظهر در دفتر ما برای قهوه باز است. لپ‌تاپ و پرسش‌هایتان را بیاورید.",
      ),
      imageSide: "end",
    },
  },
];

export const COMPANY_ABOUT_PAGE: SamplePage = {
  key: "about",
  t: {
    en: { title: "About", slug: "about", blocks: en },
    fa: { title: "درباره ما", slug: "درباره-ما", blocks: fa },
    de: { title: "Über uns", slug: "ueber-uns", blocks: ABOUT_DE },
  },
};
