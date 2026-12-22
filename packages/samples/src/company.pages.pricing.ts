import type { SamplePage } from "@pagewell/core/sandbox";
import { LISTS } from "./company.lists.js";
import { row } from "./company.pages.parts.js";
import { PRICING_DE } from "./company.pages.pricing.de.js";

// Orbita's Pricing page: monthly / yearly switch, three plans, comparison table, real costs, FAQ.

const en: SamplePage["t"]["en"]["blocks"] = [
  {
    type: "hero",
    data: {
      heading: "Your site, your AI, your Cloudflare. Simple prices.",
      subheading:
        "The platform is free on your own Cloudflare account. Pay us only if you want us to set it up and look after it.",
    },
  },
  {
    type: "plans",
    data: {
      monthly: "Monthly",
      yearly: "Yearly · 2 months free",
      note: "Your AI subscription (Claude, ChatGPT or Gemini) is yours. We never resell AI or add a charge on top.",
      items: [
        {
          name: "Self-hosted",
          for: "For people who like to do it themselves",
          price: "€0",
          per: "forever",
          note: "needs a free Cloudflare account",
          features:
            "All core features\nAI drafts and proposals\n2 languages, unlimited pages\nCommunity help",
          link: { label: "Install free", href: "/en/contact/" },
        },
        {
          name: "Set up for you",
          for: "For businesses that want it done",
          price: "€29",
          yearPrice: "€24",
          per: "/ month",
          note: "billed €290 once a year on the yearly plan",
          best: true,
          features:
            "Everything in Self-hosted\nWe install it on your Cloudflare\nUpdates and daily backups\nAI connected and profile written with you\nEmail help in 1 working day",
          link: { label: "Start 14-day trial", href: "/en/contact/" },
        },
        {
          name: "Agency",
          for: "For people who build sites for clients",
          price: "€99",
          yearPrice: "€83",
          per: "/ month",
          note: "billed €990 once a year on the yearly plan",
          features:
            "Up to 15 client sites\nOne dashboard for all sites\nYour own logo in the admin\nPriority help and a shared chat",
          link: { label: "Talk to us", href: "/en/contact/" },
        },
      ],
    },
  },
  {
    type: "compare",
    data: {
      heading: "What each plan includes",
      columns: "Self-hosted | Set up for you | Agency",
      items: [
        row("Posts, pages and photos", "✓", "✓", "✓"),
        row("Connect your own AI", "✓", "✓", "✓"),
        row("Business profile and brand voice", "✓", "✓", "✓"),
        row("Design proposals", "✓", "✓", "✓"),
        row("Apps (shop, booking, newsletter)", "✓", "✓", "✓"),
        row("Installed for you", "–", "✓", "✓"),
        row("Updates and backups", "you", "✓", "✓"),
        row("Number of sites", "1", "1", "15"),
        row("Help", "community", "email", "priority"),
      ],
    },
  },
  {
    type: "costs",
    data: {
      heading: "What a small business really pays",
      body: "An example: a café with a website in two languages, a shop and a monthly newsletter.",
      items: [
        { what: "Cloudflare hosting", who: "free plan, paid to nobody", price: "€0" },
        { what: "Your web address", who: "paid to your domain company", price: "≈ €1 / month" },
        { what: "Your AI", who: "only if you don't have one yet", price: "≈ €20 / month" },
        { what: "Orbita, set up for you", who: "optional", price: "€24–29 / month" },
      ],
    },
  },
  { type: "list-questions", data: { listId: LISTS.pricingQuestions } },
  {
    type: "cta",
    data: {
      heading: "Not sure which plan fits?",
      body: "Book a 20-minute call. We look at your site and tell you honestly.",
      link: { label: "Book a call", href: "/en/contact/" },
    },
  },
];

const fa: SamplePage["t"]["fa"]["blocks"] = [
  {
    type: "hero",
    data: {
      heading: "سایت شما، هوش مصنوعی شما، کلادفلر شما. قیمت ساده.",
      subheading:
        "پلتفرم روی حساب کلادفلر خودتان رایگان است. فقط اگر بخواهید ما راه‌اندازی و نگهداری کنیم، هزینه می‌پردازید.",
    },
  },
  {
    type: "plans",
    data: {
      monthly: "ماهانه",
      yearly: "سالانه · ۲ ماه رایگان",
      note: "اشتراک هوش مصنوعی (Claude، ChatGPT یا Gemini) مال خودتان است. ما هرگز هوش مصنوعی نمی‌فروشیم و هزینه‌ای رویش نمی‌گذاریم.",
      items: [
        {
          name: "روی کلادفلر شما",
          for: "برای کسانی که دوست دارند خودشان کار را انجام دهند",
          price: "۰ یورو",
          per: "برای همیشه",
          note: "نیاز به حساب رایگان کلادفلر",
          features:
            "همه امکانات اصلی\nپیش‌نویس و پیشنهاد هوش مصنوعی\n۲ زبان، صفحه نامحدود\nکمک از جامعه کاربران",
          link: { label: "نصب رایگان", href: "/fa/تماس/" },
        },
        {
          name: "راه‌اندازی برای شما",
          for: "برای کسب‌وکارهایی که کار آماده می‌خواهند",
          price: "۲۹ یورو",
          yearPrice: "۲۴ یورو",
          per: "در ماه",
          note: "در پلن سالانه، سالی یک بار ۲۹۰ یورو",
          best: true,
          features:
            "همه امکانات پلن رایگان\nنصب روی کلادفلر شما با ما\nبه‌روزرسانی و پشتیبان روزانه\nاتصال هوش مصنوعی و نوشتن پروفایل با شما\nپاسخ ایمیل در ۱ روز کاری",
          link: { label: "شروع آزمایشی ۱۴ روزه", href: "/fa/تماس/" },
        },
        {
          name: "آژانس",
          for: "برای کسانی که برای مشتری سایت می‌سازند",
          price: "۹۹ یورو",
          yearPrice: "۸۳ یورو",
          per: "در ماه",
          note: "در پلن سالانه، سالی یک بار ۹۹۰ یورو",
          features:
            "تا ۱۵ سایت مشتری\nیک داشبورد برای همه سایت‌ها\nلوگوی خودتان در پنل\nپشتیبانی ویژه و گفتگوی مشترک",
          link: { label: "تماس با ما", href: "/fa/تماس/" },
        },
      ],
    },
  },
  {
    type: "compare",
    data: {
      heading: "هر پلن چه چیزی دارد",
      columns: "روی کلادفلر شما | راه‌اندازی برای شما | آژانس",
      items: [
        row("پست، صفحه و عکس", "✓", "✓", "✓"),
        row("اتصال هوش مصنوعی خودتان", "✓", "✓", "✓"),
        row("پروفایل کسب‌وکار و لحن برند", "✓", "✓", "✓"),
        row("پیشنهاد طراحی", "✓", "✓", "✓"),
        row("اپ‌ها (فروشگاه، رزرو، خبرنامه)", "✓", "✓", "✓"),
        row("نصب توسط ما", "–", "✓", "✓"),
        row("به‌روزرسانی و پشتیبان", "خودتان", "✓", "✓"),
        row("تعداد سایت", "۱", "۱", "۱۵"),
        row("پشتیبانی", "جامعه", "ایمیل", "ویژه"),
      ],
    },
  },
  {
    type: "costs",
    data: {
      heading: "یک کسب‌وکار کوچک واقعاً چقدر می‌پردازد",
      body: "یک نمونه: کافه‌ای با سایت دوزبانه، فروشگاه و خبرنامه ماهانه.",
      items: [
        { what: "میزبانی کلادفلر", who: "پلن رایگان، بدون پرداخت", price: "۰ یورو" },
        { what: "نشانی سایت", who: "پرداخت به شرکت دامنه", price: "≈ ۱ یورو در ماه" },
        { what: "هوش مصنوعی شما", who: "فقط اگر هنوز ندارید", price: "≈ ۲۰ یورو در ماه" },
        { what: "اوربیتا، راه‌اندازی برای شما", who: "اختیاری", price: "۲۴ تا ۲۹ یورو در ماه" },
      ],
    },
  },
  { type: "list-questions", data: { listId: LISTS.pricingQuestions } },
  {
    type: "cta",
    data: {
      heading: "نمی‌دانید کدام پلن مناسب است؟",
      body: "یک تماس ۲۰ دقیقه‌ای رزرو کنید. سایتتان را می‌بینیم و صادقانه می‌گوییم.",
      link: { label: "رزرو تماس", href: "/fa/تماس/" },
    },
  },
];

export const COMPANY_PRICING_PAGE: SamplePage = {
  key: "pricing",
  t: {
    en: { title: "Pricing", slug: "pricing", blocks: en },
    fa: { title: "قیمت", slug: "قیمت", blocks: fa },
    de: { title: "Preise", slug: "preise", blocks: PRICING_DE },
  },
};
