import type { SamplePost } from "@pagewell/core/sandbox";
import type { RichTextNode } from "@pagewell/schemas";
import { PHOTOS } from "./company.photos.js";
import { box, checks, code, details, docOf, h2, p, pair } from "./parts.js";

// Orbita posts that use the post parts: in-short box, tick-off steps, code with copy,
// good / bad pair, facts box, open / close parts and a product card.

/** A good / bad pair of boxes from two lines of text. */
export const goodBad = (good: string, bad: string): RichTextNode =>
  pair(box("good", undefined, good), box("bad", undefined, bad));

const VOICE =
  "Voice: warm, short sentences, “we” not “I”\nAlways: name the dish, the price, the day\nNever: “amazing”, “best ever”, emojis";
const VOICE_FA =
  "لحن: گرم، جمله‌های کوتاه، «ما» نه «من»\nهمیشه: نام غذا، قیمت، روز\nهرگز: «فوق‌العاده»، «بهترین»، شکلک";
const VOICE_DE =
  "Ton: herzlich, kurze Sätze, „wir“ statt „ich“\nImmer: Gericht, Preis und Tag nennen\nNie: „fantastisch“, „das Beste überhaupt“, Emojis";

export const BRAND_VOICE_POST: SamplePost = {
  key: "brand-voice",
  category: "guides",
  tags: ["brand-voice", "claude"],
  daysAgo: 1,
  cover: PHOTOS.designer,
  t: {
    en: {
      title: "How to write a brand voice your AI will actually follow",
      slug: "write-a-brand-voice",
      summary:
        "Five short rules, three examples and the one mistake almost everyone makes. With a template you can copy.",
      body: docOf(
        p(
          "Your AI writes like the average of the internet until you tell it otherwise. A brand voice is that “otherwise”: a short page that says how your business sounds.",
        ),
        box(
          "info",
          "In short",
          "Keep it under 150 words.",
          "Show examples, not adjectives.",
          "List the words you never use.",
        ),
        h2("Five rules that work"),
        checks(
          "Describe your voice in three plain words",
          "Add two real sentences you once wrote and liked",
          "Name the facts every post must carry",
          "List words and habits you never want to see",
          "Read one draft aloud and fix the voice, not the draft",
        ),
        p(
          "Here is the template we give every new customer. Copy it into your business profile and change every line.",
        ),
        code(VOICE),
        h2("The mistake almost everyone makes"),
        p(
          "People write what they wish they sounded like. Your AI then writes posts your regulars do not recognise. Describe how you talk at the counter, not in an advert.",
        ),
        goodBad(
          "“Our plum cake is back on Saturday, €3.80 a slice.”",
          "“Indulge in our amazing, irresistible seasonal delight!”",
        ),
      ),
    },
    fa: {
      title: "چطور لحن برندی بنویسید که هوش مصنوعی‌تان واقعاً رعایت کند",
      slug: "نوشتن-لحن-برند",
      summary: "پنج قانون کوتاه، سه نمونه و یک اشتباهی که تقریباً همه می‌کنند. همراه یک الگو برای کپی.",
      body: docOf(
        p(
          "هوش مصنوعی شما تا وقتی چیز دیگری نگویید، مثل میانگین همه اینترنت می‌نویسد. لحن برند همان «چیز دیگر» است: یک صفحه کوتاه که می‌گوید کسب‌وکار شما چطور حرف می‌زند.",
        ),
        box(
          "info",
          "به طور خلاصه",
          "کمتر از ۱۵۰ کلمه نگهش دارید.",
          "نمونه بیاورید، نه صفت.",
          "کلمه‌هایی را که هرگز به کار نمی‌برید فهرست کنید.",
        ),
        h2("پنج قانونی که جواب می‌دهد"),
        checks(
          "لحنتان را در سه کلمه ساده توصیف کنید",
          "دو جمله واقعی که زمانی نوشته‌اید و دوستشان داشتید اضافه کنید",
          "اطلاعاتی را که هر پست باید داشته باشد نام ببرید",
          "کلمه‌ها و عادت‌هایی را که هرگز نمی‌خواهید ببینید فهرست کنید",
          "یک پیش‌نویس را بلند بخوانید و لحن را درست کنید، نه پیش‌نویس را",
        ),
        p(
          "این الگویی است که به هر مشتری تازه می‌دهیم. آن را در پروفایل کسب‌وکارتان کپی کنید و همه خط‌ها را تغییر دهید.",
        ),
        code(VOICE_FA),
        h2("اشتباهی که تقریباً همه می‌کنند"),
        p(
          "آدم‌ها چیزی را می‌نویسند که آرزو دارند شبیهش باشند. بعد هوش مصنوعی پست‌هایی می‌نویسد که مشتری‌های همیشگی نمی‌شناسند. بنویسید پشت پیشخوان چطور حرف می‌زنید، نه در یک آگهی.",
        ),
        goodBad(
          "«کیک آلوی ما شنبه برمی‌گردد، هر برش ۳٫۸۰ یورو.»",
          "«از شگفت‌انگیزترین و بی‌نظیرترین لذت فصل ما بهره ببرید!»",
        ),
      ),
    },
    de: {
      title: "So schreiben Sie eine Markenstimme, an die sich Ihre KI wirklich hält",
      slug: "markenstimme-schreiben",
      summary:
        "Fünf kurze Regeln, drei Beispiele und der eine Fehler, den fast alle machen. Mit einer Vorlage zum Kopieren.",
      body: docOf(
        p(
          "Ihre KI schreibt wie der Durchschnitt des Internets, bis Sie ihr etwas anderes sagen. Eine Markenstimme ist genau dieses „andere“: eine kurze Seite, die beschreibt, wie Ihr Unternehmen klingt.",
        ),
        box(
          "info",
          "Kurz gesagt",
          "Bleiben Sie unter 150 Wörtern.",
          "Zeigen Sie Beispiele statt Adjektive.",
          "Listen Sie die Wörter auf, die Sie nie verwenden.",
        ),
        h2("Fünf Regeln, die funktionieren"),
        checks(
          "Beschreiben Sie Ihren Ton in drei einfachen Wörtern",
          "Fügen Sie zwei echte Sätze hinzu, die Sie einmal geschrieben haben und mögen",
          "Nennen Sie die Fakten, die in jeden Beitrag gehören",
          "Listen Sie Wörter und Angewohnheiten auf, die Sie nie sehen möchten",
          "Lesen Sie einen Entwurf laut vor und verbessern Sie die Markenstimme, nicht den Entwurf",
        ),
        p(
          "Hier ist die Vorlage, die jeder neue Kunde von uns bekommt. Kopieren Sie sie in Ihr Unternehmensprofil und ändern Sie jede Zeile.",
        ),
        code(VOICE_DE),
        h2("Der Fehler, den fast alle machen"),
        p(
          "Viele schreiben auf, wie sie gern klingen würden. Dann schreibt die KI Beiträge, in denen Ihre Stammgäste Sie nicht wiedererkennen. Beschreiben Sie, wie Sie an der Theke sprechen, nicht wie in einer Anzeige.",
        ),
        goodBad(
          "„Unser Pflaumenkuchen ist am Samstag wieder da, 3,80 € das Stück.“",
          "„Gönnen Sie sich unseren fantastischen, unwiderstehlichen Genuss der Saison!“",
        ),
      ),
    },
  },
};

export const NO_PUBLISH_POST: SamplePost = {
  key: "why-no-publish",
  category: "ai",
  tags: ["safety"],
  daysAgo: 9,
  cover: PHOTOS.meeting,
  t: {
    en: {
      title: "Why our AI can't press Publish",
      slug: "why-our-ai-cant-publish",
      summary: "Drafts only is not a missing feature. It is the most important one we have.",
      body: docOf(
        p(
          "Every few weeks someone asks us for an “auto-publish” switch. The AI writes good posts, they say, so why not let it post them straight away? Our answer is always the same: no.",
        ),
        p(
          "Your website speaks for your business. A wrong price, a closed day that is actually open, a joke that lands badly: these cost real customers. A person who knows the business should see every word before the world does.",
        ),
        box(
          "facts",
          "The facts",
          "AI tools in Orbita can only create drafts and proposals.",
          "Publishing, deleting and settings are not on the AI's menu at all.",
          "Every AI action is written to the activity log.",
        ),
        details(
          "What happens if an AI asks to publish anyway?",
          "Nothing. The tool does not exist for it, so the request fails and the attempt is logged. Your site stays exactly as it was.",
        ),
        goodBad(
          "The AI prepares five drafts; you approve four on Sunday evening.",
          "The AI posts a holiday notice at 3 a.m. with the wrong date.",
        ),
        p(
          "Approving takes seconds. It is the cheapest insurance your website will ever have, and it keeps you in charge of your own voice.",
        ),
      ),
    },
    fa: {
      title: "چرا هوش مصنوعی ما نمی‌تواند انتشار را بزند",
      slug: "چرا-هوش-مصنوعی-منتشر-نمی-کند",
      summary: "فقط پیش‌نویس، کمبود نیست. مهم‌ترین امکان ماست.",
      body: docOf(
        p(
          "هر چند هفته یک بار کسی از ما کلید «انتشار خودکار» می‌خواهد. می‌گویند هوش مصنوعی پست‌های خوبی می‌نویسد، پس چرا همان لحظه منتشرشان نکند؟ جواب ما همیشه یکی است: نه.",
        ),
        p(
          "سایت شما از طرف کسب‌وکارتان حرف می‌زند. قیمتی اشتباه، روز تعطیلی که در واقع باز است، شوخی‌ای که بد برداشت می‌شود: این‌ها مشتری واقعی را از دست می‌دهند. کسی که کسب‌وکار را می‌شناسد باید هر کلمه را پیش از همه ببیند.",
        ),
        box(
          "facts",
          "واقعیت‌ها",
          "ابزارهای هوش مصنوعی در اوربیتا فقط پیش‌نویس و پیشنهاد می‌سازند.",
          "انتشار، حذف و تنظیمات اصلاً در منوی هوش مصنوعی نیست.",
          "هر کار هوش مصنوعی در گزارش فعالیت ثبت می‌شود.",
        ),
        details(
          "اگر هوش مصنوعی باز هم بخواهد منتشر کند چه می‌شود؟",
          "هیچ. چنین ابزاری برایش وجود ندارد، پس درخواست شکست می‌خورد و تلاشش ثبت می‌شود. سایت شما دقیقاً همان‌طور که بود می‌ماند.",
        ),
        goodBad(
          "هوش مصنوعی پنج پیش‌نویس آماده می‌کند و شما یکشنبه‌شب چهارتا را تأیید می‌کنید.",
          "هوش مصنوعی ساعت ۳ بامداد اطلاعیه تعطیلی را با تاریخ اشتباه منتشر می‌کند.",
        ),
        p(
          "تأیید چند ثانیه طول می‌کشد. ارزان‌ترین بیمه‌ای است که سایتتان خواهد داشت و اختیار لحن خودتان را در دست خودتان نگه می‌دارد.",
        ),
      ),
    },
    de: {
      title: "Warum unsere KI nicht auf „Veröffentlichen“ klicken kann",
      slug: "warum-unsere-ki-nicht-veroeffentlicht",
      summary: "Nur Entwürfe: Das ist keine fehlende Funktion, sondern unsere wichtigste.",
      body: docOf(
        p(
          "Alle paar Wochen wünscht sich jemand von uns einen Schalter für „automatisch veröffentlichen“. Die KI schreibt doch gute Beiträge, heißt es, warum soll sie die nicht gleich online stellen? Unsere Antwort ist immer dieselbe: nein.",
        ),
        p(
          "Ihre Website spricht für Ihr Unternehmen. Ein falscher Preis, ein Ruhetag, der gar keiner ist, ein Witz, der schlecht ankommt: So etwas kostet echte Kunden. Wer das Unternehmen kennt, sollte jedes Wort sehen, bevor die Welt es sieht.",
        ),
        box(
          "facts",
          "Die Fakten",
          "KI-Werkzeuge in Orbita können nur Entwürfe und Vorschläge anlegen.",
          "Veröffentlichen, Löschen und Einstellungen stehen gar nicht im Menü der KI.",
          "Jede Aktion der KI steht im Aktivitätsprotokoll.",
        ),
        details(
          "Was passiert, wenn eine KI trotzdem veröffentlichen will?",
          "Nichts. Dieses Werkzeug gibt es für sie nicht, also schlägt die Anfrage fehl und der Versuch wird protokolliert. Ihre Website bleibt genau, wie sie war.",
        ),
        goodBad(
          "Die KI bereitet fünf Entwürfe vor, Sie geben am Sonntagabend vier davon frei.",
          "Die KI veröffentlicht um 3 Uhr nachts einen Urlaubshinweis mit falschem Datum.",
        ),
        p(
          "Das Freigeben dauert Sekunden. Es ist die günstigste Versicherung, die Ihre Website je haben wird, und Ihre Stimme bleibt in Ihrer Hand.",
        ),
      ),
    },
  },
};
