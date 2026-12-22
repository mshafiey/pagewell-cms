import type { PluginWords } from "@pagewell/plugin-sdk";

/** The question for the visitor. The type asks for every language Pagewell supports. */
export const CONSENT_TEXTS = {
  question: {
    en: "May we count your visit with Google Analytics? It sets cookies and sends data about your visit to Google. You can change your answer at any time at the end of the page.",
    fa: "آیا اجازه می‌دهید بازدید شما را با گوگل آنالیتیکس بشماریم؟ این سرویس کوکی ذخیره می‌کند و داده‌های بازدید شما را به گوگل می‌فرستد. پاسخ خود را هر زمان می‌توانید در پایان صفحه تغییر دهید.",
    de: "Dürfen wir Ihren Besuch mit Google Analytics zählen? Der Dienst setzt Cookies und sendet Daten über Ihren Besuch an Google. Sie können Ihre Antwort jederzeit am Ende der Seite ändern.",
  },
  yes: { en: "Yes, allow", fa: "بله، اجازه می‌دهم", de: "Ja, erlauben" },
  no: { en: "No, do not allow", fa: "نه، اجازه نمی‌دهم", de: "Nein, nicht erlauben" },
  change: {
    en: "Google Analytics: change my answer",
    fa: "گوگل آنالیتیکس: تغییر پاسخ من",
    de: "Google Analytics: meine Antwort ändern",
  },
} satisfies PluginWords;
