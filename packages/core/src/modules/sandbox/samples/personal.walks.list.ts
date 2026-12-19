import type { Locale } from "@pagewell/schemas";

// The six walks of Sam's Walks page in every language, with their place on the drawn map.

type Walk = {
  km: number;
  climb: number;
  x: number;
  y: number;
  en: [name: string, region: string, level: string, time: string, text: string];
  fa: [name: string, region: string, level: string, time: string, text: string];
  de: [name: string, region: string, level: string, time: string, text: string];
};

const WALKS: Walk[] = [
  {
    km: 62,
    climb: 360,
    x: 40,
    y: 84,
    en: [
      "Lake Constance path",
      "Lake Constance",
      "easy",
      "3 days",
      "Orchards, ferries and cake. A perfect first multi-day walk.",
    ],
    fa: [
      "مسیر دریاچه کنستانس",
      "دریاچه کنستانس",
      "آسان",
      "۳ روز",
      "باغ میوه، کشتی و کیک. بهترین اولین پیاده‌روی چندروزه.",
    ],
    de: [
      "Bodensee-Rundweg",
      "Bodensee",
      "leicht",
      "3 Tage",
      "Obstwiesen, Fähren und Kuchen. Perfekt als erste Mehrtagestour.",
    ],
  },
  {
    km: 98,
    climb: 2900,
    x: 24,
    y: 80,
    en: [
      "Westweg, north part",
      "Black Forest",
      "medium",
      "5 days",
      "Dark forest, high moors and towers with long views.",
    ],
    fa: [
      "وست‌وگ، بخش شمالی",
      "جنگل سیاه",
      "متوسط",
      "۵ روز",
      "جنگل تیره، مرداب‌های بلند و برج‌هایی با منظره دور.",
    ],
    de: [
      "Westweg, Nordteil",
      "Schwarzwald",
      "mittel",
      "5 Tage",
      "Dunkler Wald, Hochmoore und Türme mit weiter Aussicht.",
    ],
  },
  {
    km: 14,
    climb: 620,
    x: 22,
    y: 88,
    en: [
      "Feldberg loop",
      "Black Forest",
      "medium",
      "5 h",
      "The highest point in the Black Forest. Turn back if the fog comes.",
    ],
    fa: ["حلقه فلدبرگ", "جنگل سیاه", "متوسط", "۵ ساعت", "بلندترین نقطه جنگل سیاه. اگر مه آمد برگردید."],
    de: [
      "Feldberg-Runde",
      "Schwarzwald",
      "mittel",
      "5 Std.",
      "Der höchste Punkt im Schwarzwald. Kehr um, wenn der Nebel kommt.",
    ],
  },
  {
    km: 22,
    climb: 850,
    x: 20,
    y: 55,
    en: [
      "Rheinsteig, Kaub to St. Goarshausen",
      "Middle Rhine",
      "medium",
      "7 h",
      "Vineyards, steep steps and the Loreley rock above the river.",
    ],
    fa: [
      "راینشتایگ، کاوب تا سنت گوارسهاوزن",
      "راین میانه",
      "متوسط",
      "۷ ساعت",
      "تاکستان، پله‌های تند و صخره لورلای بالای رود.",
    ],
    de: [
      "Rheinsteig, Kaub bis St. Goarshausen",
      "Mittelrhein",
      "mittel",
      "7 Std.",
      "Weinberge, steile Stufen und der Loreleyfelsen über dem Fluss.",
    ],
  },
  {
    km: 21,
    climb: 880,
    x: 52,
    y: 36,
    en: [
      "Brocken from Bad Harzburg",
      "Harz",
      "hard",
      "7 h",
      "The long way up through old forest. Steam train back down.",
    ],
    fa: [
      "بروکن از باد هارتسبورگ",
      "هارتس",
      "سخت",
      "۷ ساعت",
      "راه طولانی بالا از میان جنگل کهن. برگشت با قطار بخار.",
    ],
    de: [
      "Brocken ab Bad Harzburg",
      "Harz",
      "schwer",
      "7 Std.",
      "Der lange Weg hinauf durch alten Wald. Zurück mit der Dampfbahn.",
    ],
  },
  {
    km: 112,
    climb: 4300,
    x: 80,
    y: 52,
    en: [
      "Malerweg",
      "Saxon Switzerland",
      "hard",
      "8 days",
      "Sandstone towers, iron ladders and the Elbe below.",
    ],
    fa: ["مالرویگ", "سوئیس ساکسونی", "سخت", "۸ روز", "برج‌های ماسه‌سنگی، نردبان‌های آهنی و البه در پایین."],
    de: [
      "Malerweg",
      "Sächsische Schweiz",
      "schwer",
      "8 Tage",
      "Sandsteintürme, Eisenleitern und unten die Elbe.",
    ],
  },
];

export const walks = (locale: Locale) =>
  WALKS.map((w) => {
    const [name, region, level, time, text] = w[locale];
    return { name, region, level, km: w.km, climb: w.climb, time, text, x: w.x, y: w.y };
  });
