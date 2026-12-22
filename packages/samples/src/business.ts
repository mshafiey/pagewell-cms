import type { SampleBusiness } from "@pagewell/core/sandbox";
import type { PresetId } from "@pagewell/schemas";

// Business and voice for each sample: the owner's AI reads it while they try the sample site.

export const SAMPLE_BUSINESS: Record<PresetId, SampleBusiness> = {
  company: {
    en: {
      about: "Orbita helps small teams publish their website without a developer.",
      offers: [{ name: "Setup in a day", note: "We move your old site for you" }],
      audience: "Small businesses and clubs with no web person.",
      goals: ["More demo calls"],
      tone: ["clear", "helpful", "calm"],
      say: ["in plain words", "you approve every change"],
      neverSay: ["leading", "number one", "revolutionary"],
      example: "Your new menu is live in five minutes, and nothing goes out before you say yes.",
      askFirst: "Prices and customer names.",
    },
    fa: {
      about: "برایت‌لاین به تیم‌های کوچک کمک می‌کند بدون برنامه‌نویس وب‌سایتشان را منتشر کنند.",
      offers: [{ name: "راه‌اندازی در یک روز", note: "سایت قدیمی‌تان را خودمان منتقل می‌کنیم" }],
      audience: "کسب‌وکارها و باشگاه‌های کوچکی که آدم وب ندارند.",
      goals: ["تماس‌های دمو بیشتر"],
      tone: ["روشن", "کمک‌کننده", "آرام"],
      say: ["با کلمه‌های ساده", "هر تغییر را شما تأیید می‌کنید"],
      neverSay: ["پیشرو", "شمارهٔ یک", "انقلابی"],
      example: "منوی تازه‌تان در پنج دقیقه روی سایت است و هیچ چیز پیش از تأیید شما منتشر نمی‌شود.",
      askFirst: "قیمت‌ها و نام مشتری‌ها.",
    },
    de: {
      about: "Orbita hilft kleinen Teams, ihre Website ohne Entwickler zu veröffentlichen.",
      offers: [{ name: "Einrichtung an einem Tag", note: "Wir ziehen Ihre alte Website für Sie um" }],
      audience: "Kleine Unternehmen und Vereine, die niemanden fürs Web haben.",
      goals: ["Mehr Demo-Gespräche"],
      tone: ["klar", "hilfsbereit", "ruhig"],
      say: ["in einfachen Worten", "Sie geben jede Änderung frei"],
      neverSay: ["führend", "Nummer eins", "revolutionär"],
      example: "Ihre neue Speisekarte ist in fünf Minuten online, und nichts geht raus, bevor Sie Ja sagen.",
      askFirst: "Preise und Namen von Kunden.",
    },
  },
  personal: {
    en: {
      about: "Sam writes about long walks, books and small things noticed on the way.",
      audience: "Friends, and people who like slow walks.",
      goals: ["One post a week"],
      tone: ["personal", "quiet", "curious"],
      neverSay: ["hack", "game changer"],
      example:
        "The lake was flat this morning. I walked the long way round and thought about nothing at all.",
      askFirst: "Anything about other people.",
    },
    fa: {
      about: "سام دربارهٔ پیاده‌روی‌های طولانی، کتاب‌ها و چیزهای کوچکی که در راه می‌بیند می‌نویسد.",
      audience: "دوستان، و کسانی که پیاده‌روی آرام را دوست دارند.",
      goals: ["هفته‌ای یک نوشته"],
      tone: ["شخصی", "آرام", "کنجکاو"],
      neverSay: ["ترفند", "متحول‌کننده"],
      example: "دریاچه امروز صبح صاف بود. راه طولانی را دور زدم و به هیچ چیز فکر نکردم.",
      askFirst: "هر چیزی دربارهٔ آدم‌های دیگر.",
    },
    de: {
      about: "Sam schreibt über lange Wanderungen, Bücher und kleine Dinge, die unterwegs auffallen.",
      audience: "Freunde und alle, die langsame Spaziergänge mögen.",
      goals: ["Ein Beitrag pro Woche"],
      tone: ["persönlich", "leise", "neugierig"],
      neverSay: ["Hack", "Gamechanger"],
      example:
        "Der See lag heute Morgen ganz glatt da. Ich bin den langen Weg gegangen und habe an gar nichts gedacht.",
      askFirst: "Alles über andere Menschen.",
    },
  },
};
