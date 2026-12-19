import { SITE_NAME_MAX } from "./instructions.js";

/** The short welcome the AI shows the owner in a new chat. Site facts are passed in, quoted as data. */
export type WelcomeState = "interview" | "waiting" | "write";
export interface WelcomeFacts {
  siteName: string;
  /** What the first choice is about: an empty profile, changes that wait, or neither. */
  state: WelcomeState;
  /** How many changes wait for the owner's OK. */
  waiting: number;
  inboxUrl: string;
}

/** Which first step fits: the profile first, then what waits, else writing. */
export function welcomeState(facts: {
  profileEmpty: boolean;
  canInterview: boolean;
  waiting: number;
}): WelcomeState {
  if (facts.profileEmpty && facts.canInterview) return "interview";
  return facts.waiting > 0 ? "waiting" : "write";
}

type Text = {
  hello: (name: string) => string;
  can: string;
  drafts: string;
  steps: string;
  inbox: (url: string, n: number) => string;
  ask: string;
  choices: Record<"interview" | "waiting" | "post" | "page" | "profile", (n: number) => string>;
};

/**
 * One text per site locale. The keys must match `LOCALES` in `@pagewell/i18n` (a test checks it), so a new
 * language cannot ship without its welcome.
 */
const TEXT = {
  en: {
    hello: (name) => `Hi! I am connected to your site ${name}.`,
    can: "What I can do: write posts, add photos, keep your Business and voice profile up to date, and change your pages, menu and look in a test preview that you apply.",
    drafts: "Everything I write is a draft. Nothing goes live by itself:",
    steps: "I write a draft → you check it → you approve it → it is live.",
    inbox: (url, n) =>
      `Your approvals: ${url} (${n === 0 ? "nothing waits right now" : n === 1 ? "1 change waits for you" : `${n} changes wait for you`}).`,
    ask: "What shall we do first?",
    choices: {
      interview: () => "Tell me about your business (about 5 minutes), so I write in your voice.",
      waiting: (n) =>
        n === 1
          ? "Look at the change that waits for your OK."
          : `Look at the ${n} changes that wait for your OK.`,
      post: () => "Write a new post.",
      page: () => "Write or change a page.",
      profile: () => "Update your business profile.",
    },
  },
  fa: {
    hello: (name) => `سلام! من به سایت شما ${name} وصل هستم.`,
    can: "کارهایی که می‌کنم: نوشته می‌نویسم، عکس اضافه می‌کنم، بخش «کسب‌وکار و لحن» شما را به‌روز نگه می‌دارم و صفحه‌ها، منو و ظاهر سایت را در پیش‌نمایش آزمایشی تغییر می‌دهم تا شما اعمالش کنید.",
    drafts: "هر چه می‌نویسم پیش‌نویس است. هیچ چیز خودبه‌خود منتشر نمی‌شود:",
    steps: "من پیش‌نویس می‌نویسم ← شما نگاه می‌کنید ← شما تأیید می‌کنید ← منتشر می‌شود.",
    inbox: (url, n) =>
      `تأییدهای شما: ${url} (${n === 0 ? "الان چیزی منتظر نیست" : `${n} تغییر منتظر شماست`}).`,
    ask: "اول چه کار کنیم؟",
    choices: {
      interview: () => "از کسب‌وکارتان بگویید (حدود ۵ دقیقه) تا با لحن شما بنویسم.",
      waiting: (n) => `${n} تغییری را که منتظر تأیید شماست ببینیم.`,
      post: () => "یک نوشتهٔ تازه بنویسم.",
      page: () => "یک صفحه بنویسم یا تغییر بدهم.",
      profile: () => "بخش «کسب‌وکار و لحن» شما را به‌روز کنم.",
    },
  },
  de: {
    hello: (name) => `Hallo! Ich bin mit Ihrer Website ${name} verbunden.`,
    can: "Das kann ich: Beiträge schreiben, Fotos hinzufügen, Ihr Profil „Business and voice“ aktuell halten und Seiten, Menü und Aussehen in einer Testvorschau ändern, die Sie dann übernehmen.",
    drafts: "Alles, was ich schreibe, ist ein Entwurf. Nichts geht von allein online:",
    steps: "Ich schreibe einen Entwurf → Sie prüfen ihn → Sie geben ihn frei → er ist online.",
    inbox: (url, n) =>
      `Ihre Freigaben: ${url} (${n === 0 ? "im Moment wartet nichts" : n === 1 ? "1 Änderung wartet auf Sie" : `${n} Änderungen warten auf Sie`}).`,
    ask: "Womit fangen wir an?",
    choices: {
      interview: () =>
        "Erzählen Sie mir von Ihrem Unternehmen (etwa 5 Minuten), damit ich in Ihrem Ton schreibe.",
      waiting: (n) =>
        n === 1
          ? "Die Änderung ansehen, die auf Ihre Freigabe wartet."
          : `Die ${n} Änderungen ansehen, die auf Ihre Freigabe warten.`,
      post: () => "Einen neuen Beitrag schreiben.",
      page: () => "Eine Seite schreiben oder ändern.",
      profile: () => "Ihr Unternehmensprofil aktualisieren.",
    },
  },
} as const satisfies Record<string, Text>;

/** A locale that has a welcome text: every locale of `@pagewell/i18n`. */
export type WelcomeLocale = keyof typeof TEXT;

const CHOICES: Record<WelcomeState, (keyof Text["choices"])[]> = {
  interview: ["interview", "post", "page"],
  waiting: ["waiting", "post", "page"],
  write: ["post", "page", "profile"],
};

/** About ten short lines: what I can do, drafts only, "draft → check → approve → live", the inbox link, three choices. */
export function composeWelcome(locale: WelcomeLocale, facts: WelcomeFacts): string {
  const t: Text = TEXT[locale];
  // The AI shows this text as it is, so the name also loses what could make a link or an image.
  const name = JSON.stringify(facts.siteName.replace(/[[\]()<>`]/g, "").slice(0, SITE_NAME_MAX));
  const choices = CHOICES[facts.state].map((key, i) => `${i + 1}. ${t.choices[key](facts.waiting)}`);
  return [
    t.hello(name),
    t.can,
    t.drafts,
    t.steps,
    t.inbox(facts.inboxUrl, facts.waiting),
    t.ask,
    ...choices,
  ].join("\n");
}
