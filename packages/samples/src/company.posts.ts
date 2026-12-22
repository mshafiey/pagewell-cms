import type { SampleCategory, SamplePost, SampleTag } from "@pagewell/core/sandbox";
import { PHOTOS } from "./company.photos.js";
import { story } from "./parts.js";

// The Orbita blog: guides, customer stories, product news, AI and safety.

const cat = (
  key: string,
  icon: SampleCategory["icon"],
  color: SampleCategory["color"],
  t: SampleCategory["t"],
) => ({
  key,
  icon,
  color,
  t,
});

export const COMPANY_CATEGORIES: SampleCategory[] = [
  cat("guides", "school", "violet", {
    en: {
      name: "Guides",
      slug: "guides",
      description: "Short, practical how-tos for running your site with your own AI.",
    },
    fa: {
      name: "راهنما",
      slug: "راهنما",
      description: "راهنماهای کوتاه و کاربردی برای اداره سایت با هوش مصنوعی خودتان.",
    },
    de: {
      name: "Anleitungen",
      slug: "anleitungen",
      description: "Kurze, praktische Anleitungen für den Betrieb Ihrer Website mit Ihrer eigenen KI.",
    },
  }),
  cat("stories", "city", "mint", {
    en: {
      name: "Customer stories",
      slug: "customer-stories",
      description: "Cafés, shops and agencies tell how they work with Orbita.",
    },
    fa: {
      name: "داستان مشتری",
      slug: "داستان-مشتری",
      description: "کافه‌ها، مغازه‌ها و آژانس‌ها می‌گویند چطور با اوربیتا کار می‌کنند.",
    },
    de: {
      name: "Kundengeschichten",
      slug: "kundengeschichten",
      description: "Cafés, Läden und Agenturen erzählen, wie sie mit Orbita arbeiten.",
    },
  }),
  cat("product", "news", "sky", {
    en: {
      name: "Product news",
      slug: "product-news",
      description: "What is new in Orbita, and why we built it that way.",
    },
    fa: {
      name: "خبر محصول",
      slug: "خبر-محصول",
      description: "تازه‌های اوربیتا و اینکه چرا آن‌ها را این‌طور ساختیم.",
    },
    de: {
      name: "Produktneuheiten",
      slug: "produktneuheiten",
      description: "Was bei Orbita neu ist und warum wir es so gebaut haben.",
    },
  }),
  cat("ai", "health", "rose", {
    en: {
      name: "AI and safety",
      slug: "ai-and-safety",
      description: "How we keep your AI helpful, and a person in charge.",
    },
    fa: {
      name: "هوش مصنوعی و ایمنی",
      slug: "هوش-مصنوعی-و-ایمنی",
      description: "چطور هوش مصنوعی شما مفید می‌ماند و تصمیم با یک آدم است.",
    },
    de: {
      name: "KI und Sicherheit",
      slug: "ki-und-sicherheit",
      description: "Wie Ihre KI hilfreich bleibt und ein Mensch die Verantwortung behält.",
    },
  }),
];

const tag = (key: string, en: string, fa: string, de: string, faSlug = fa.replace(/ /g, "-")) => ({
  key,
  t: {
    en: { name: en, slug: key },
    fa: { name: fa, slug: faSlug },
    de: { name: de, slug: de.toLowerCase().replace(/ /g, "-") },
  },
});

export const COMPANY_TAGS: SampleTag[] = [
  tag("claude", "Claude", "Claude", "Claude", "claude"),
  tag("chatgpt", "ChatGPT", "ChatGPT", "ChatGPT", "chatgpt"),
  tag("gemini", "Gemini", "Gemini", "Gemini", "gemini"),
  tag("brand-voice", "Brand voice", "لحن برند", "Markenstimme"),
  tag("safety", "Safety", "ایمنی", "Sicherheit"),
  tag("cloudflare", "Cloudflare", "کلادفلر", "Cloudflare"),
  tag("small-business", "Small business", "کسب‌وکار کوچک", "Kleine Unternehmen"),
  tag("apps", "Apps", "اپ‌ها", "Apps"),
  tag("languages", "Two languages", "دو زبان", "Zwei Sprachen"),
];

export const COMPANY_POSTS: SamplePost[] = [
  story(
    "harbour-cafe",
    { category: "stories", tags: ["claude", "small-business"], daysAgo: 3, cover: PHOTOS.team },
    {
      title: "Harbour Café: a week of posts in five minutes",
      slug: "harbour-cafe-a-week-of-posts",
      summary: "How a two-person café uses Claude to prepare posts, the menu page and seasonal banners.",
      body: [
        "Lena Fischer runs Harbour Café with her brother, a small café by the old harbour. For years the website was the last thing on her list. The opening hours were wrong every December, and the menu page still showed last summer's iced tea.",
        "Now she sends Claude a short message on Sunday evening: what is new, what ran out, which cake is back. Claude already knows the café from its profile, so it writes in Lena's voice and in both languages.",
        "> I used to feel guilty about the website. Now it is the easiest part of my week.",
        "On Monday morning three drafts are waiting: a short post, an updated menu page and sometimes a new banner. Lena reads them with her first coffee, changes a word or two and presses Approve.",
        "Nothing goes live without her. Last month Claude suggested a winter banner with snow, and Lena rejected it: the café has a sunny terrace and she wanted to show it. The next proposal was right.",
      ],
    },
    {
      title: "کافه بندر: پست‌های یک هفته در پنج دقیقه",
      slug: "کافه-بندر-پست-های-یک-هفته",
      summary: "یک کافه دونفره چطور با Claude پست، صفحه منو و بنر فصلی آماده می‌کند.",
      body: [
        "لنا فیشر کافه بندر را با برادرش اداره می‌کند؛ کافه‌ای کوچک کنار بندر قدیمی. سال‌ها سایت آخرین کار فهرستش بود. ساعت کاری هر آذر اشتباه بود و صفحه منو هنوز چای سرد تابستان پیش را نشان می‌داد.",
        "حالا یکشنبه‌شب‌ها یک پیام کوتاه برای Claude می‌فرستد: چه چیزی تازه است، چه چیزی تمام شده و کدام کیک برگشته. Claude کافه را از روی پروفایلش می‌شناسد، پس با لحن خود لنا و به هر دو زبان می‌نویسد.",
        "> قبلاً بابت سایت عذاب وجدان داشتم. حالا ساده‌ترین بخش هفته‌ام است.",
        "صبح دوشنبه سه پیش‌نویس منتظر است: یک پست کوتاه، صفحه منوی به‌روز و گاهی یک بنر تازه. لنا با اولین قهوه‌اش آن‌ها را می‌خواند، یکی دو کلمه را عوض می‌کند و تأیید را می‌زند.",
        "بدون او هیچ چیز منتشر نمی‌شود. ماه پیش Claude بنری زمستانی با برف پیشنهاد داد و لنا آن را رد کرد: کافه تراسی آفتابی دارد و او می‌خواست همان را نشان دهد. پیشنهاد بعدی درست بود.",
      ],
    },
    {
      title: "Harbour Café: Beiträge für eine Woche in fünf Minuten",
      slug: "hafencafe-beitraege-fuer-eine-woche",
      summary:
        "Wie ein Café mit zwei Leuten mit Claude Beiträge, Speisekarte und saisonale Banner vorbereitet.",
      body: [
        "Lena Fischer führt mit ihrem Bruder das Hafencafé, ein kleines Café am alten Hafen. Jahrelang stand die Website ganz unten auf ihrer Liste. Jeden Dezember stimmten die Öffnungszeiten nicht, und auf der Speisekarte stand noch der Eistee vom letzten Sommer.",
        "Heute schickt sie Claude am Sonntagabend eine kurze Nachricht: was neu ist, was ausverkauft ist, welcher Kuchen zurück ist. Claude kennt das Café schon aus dem Profil und schreibt deshalb in Lenas Ton und in beiden Sprachen.",
        "> Früher hatte ich wegen der Website ein schlechtes Gewissen. Heute ist sie der einfachste Teil meiner Woche.",
        "Am Montagmorgen warten drei Entwürfe: ein kurzer Beitrag, eine aktualisierte Speisekarte und manchmal ein neues Banner. Lena liest sie beim ersten Kaffee, ändert ein, zwei Wörter und klickt auf Freigeben.",
        "Ohne sie geht nichts online. Letzten Monat schlug Claude ein Winterbanner mit Schnee vor, und Lena lehnte ab: Das Café hat eine sonnige Terrasse, und die wollte sie zeigen. Der nächste Vorschlag passte.",
      ],
    },
  ),
  story(
    "design-proposals",
    { category: "product", tags: ["claude", "gemini"], daysAgo: 6, cover: PHOTOS.designer },
    {
      title: "New: design proposals, side by side",
      slug: "design-proposals-side-by-side",
      summary: "Your AI can now suggest a new home page. You compare it with today's site and decide.",
      body: [
        "Until now your AI could write posts and build pages, but the look of your site stayed in your hands alone. Many of you asked for help there too: a seasonal banner, a calmer colour, a home page that shows the new shop.",
        "From this week an owner's AI can prepare a design proposal. It picks sections, writes their text and suggests photos from your library. The proposal never touches your live site.",
        "## How you decide",
        "In Edit my website you see the proposal in a test preview, on phone and computer. Apply it, throw it away, or change what you like before you apply.",
        "Proposals are kept in the activity log with the message that started them, so you can always see why a change was suggested.",
      ],
    },
    {
      title: "تازه: پیشنهاد طراحی، کنار هم",
      slug: "پیشنهاد-طراحی-کنار-هم",
      summary:
        "هوش مصنوعی حالا می‌تواند صفحه اول تازه پیشنهاد دهد. آن را با سایت امروز مقایسه می‌کنید و تصمیم می‌گیرید.",
      body: [
        "تا امروز هوش مصنوعی شما می‌توانست پست بنویسد و صفحه بسازد، اما ظاهر سایت فقط در دست خودتان بود. خیلی از شما همین‌جا هم کمک خواستید: یک بنر فصلی، رنگی آرام‌تر، صفحه اولی که فروشگاه تازه را نشان دهد.",
        "از این هفته هوش مصنوعی مالک سایت می‌تواند پیشنهاد طراحی آماده کند. بخش‌ها را انتخاب می‌کند، متنشان را می‌نویسد و از کتابخانه شما عکس پیشنهاد می‌دهد. این پیشنهاد هرگز به سایت زنده دست نمی‌زند.",
        "## چطور تصمیم می‌گیرید",
        "در «ویرایش وب‌سایت من»، پیشنهاد را در پیش‌نمایش آزمایشی می‌بینید، هم در گوشی و هم در رایانه. اعمالش کنید، کنارش بگذارید یا پیش از اعمال هرچه را دوست دارید تغییر دهید.",
        "پیشنهادها همراه پیامی که شروعشان کرده در گزارش فعالیت می‌مانند، پس همیشه می‌دانید چرا تغییری پیشنهاد شده است.",
      ],
    },
    {
      title: "Neu: Designvorschläge im direkten Vergleich",
      slug: "designvorschlaege-im-vergleich",
      summary:
        "Ihre KI kann jetzt eine neue Startseite vorschlagen. Sie vergleichen sie mit der heutigen und entscheiden.",
      body: [
        "Bisher konnte Ihre KI Beiträge schreiben und Seiten bauen, aber das Aussehen Ihrer Website lag allein in Ihrer Hand. Viele von Ihnen wünschten sich auch dort Hilfe: ein Banner zur Saison, eine ruhigere Farbe, eine Startseite, die den neuen Shop zeigt.",
        "Seit dieser Woche kann die KI eines Inhabers einen Designvorschlag vorbereiten. Sie wählt Abschnitte aus, schreibt die Texte dazu und schlägt Fotos aus Ihrer Bibliothek vor. Ihre Live-Website bleibt dabei immer unberührt.",
        "## So entscheiden Sie",
        "Unter „Meine Website bearbeiten“ sehen Sie den Vorschlag in einer Testvorschau, auf Handy und Computer. Übernehmen Sie ihn, verwerfen Sie ihn, oder ändern Sie vorher, was Sie möchten.",
        "Vorschläge bleiben im Aktivitätsprotokoll, zusammen mit der Nachricht, die sie ausgelöst hat. So sehen Sie immer, warum eine Änderung vorgeschlagen wurde.",
      ],
    },
  ),
  story(
    "agency-monday",
    { category: "stories", tags: ["chatgpt", "small-business"], daysAgo: 15, cover: PHOTOS.meeting },
    {
      title: "An agency with 12 sites and one Monday morning",
      slug: "an-agency-with-12-sites",
      summary: "How Pixel & Pine reviews all client drafts in one list.",
      body: [
        "Pixel & Pine is a three-person agency in Leipzig. They look after twelve websites: two bakeries, a dentist, a bike shop, a yoga studio and a handful of craftspeople.",
        "Each client connects their own AI. Some use ChatGPT, some Claude, one uses Gemini. The agency never sees their AI accounts and never pays for them.",
        "Every Monday at nine, Jan opens the agency dashboard. All new drafts from all twelve sites are in one list, with the client's name and the AI that wrote them. He checks the facts, fixes a link and sends each draft back to its owner for the final yes.",
        "> We stopped writing posts. We started editing them. Our clients get more, and we spend our time on design again.",
        "The rule stays the same on every site: the AI prepares, a person decides. For Pixel & Pine that person is usually the client, and that is exactly how they like it.",
      ],
    },
    {
      title: "آژانسی با ۱۲ سایت و یک صبح دوشنبه",
      slug: "آژانسی-با-۱۲-سایت",
      summary: "پیکسل و کاج چطور همه پیش‌نویس‌های مشتری‌ها را در یک فهرست بررسی می‌کند.",
      body: [
        "پیکسل و کاج آژانسی سه‌نفره در لایپزیگ است. از دوازده سایت نگهداری می‌کنند: دو نانوایی، یک دندان‌پزشک، یک دوچرخه‌فروشی، یک باشگاه یوگا و چند صنعتگر.",
        "هر مشتری هوش مصنوعی خودش را وصل می‌کند. بعضی ChatGPT دارند، بعضی Claude و یکی Gemini. آژانس هرگز حساب هوش مصنوعی آن‌ها را نمی‌بیند و هزینه‌اش را نمی‌پردازد.",
        "هر دوشنبه ساعت ۹ یان داشبورد آژانس را باز می‌کند. همه پیش‌نویس‌های تازه هر دوازده سایت در یک فهرست است، با نام مشتری و هوش مصنوعی‌ای که آن را نوشته. اطلاعات را بررسی می‌کند، پیوندی را درست می‌کند و هر پیش‌نویس را برای تأیید آخر به صاحبش برمی‌گرداند.",
        "> دیگر پست نمی‌نویسیم، ویرایششان می‌کنیم. مشتری‌ها بیشتر می‌گیرند و ما دوباره وقتمان را صرف طراحی می‌کنیم.",
        "قانون در همه سایت‌ها یکی است: هوش مصنوعی آماده می‌کند، آدم تصمیم می‌گیرد. برای پیکسل و کاج آن آدم معمولاً خود مشتری است و آن‌ها دقیقاً همین را می‌خواهند.",
      ],
    },
    {
      title: "Eine Agentur mit 12 Websites und ein Montagmorgen",
      slug: "eine-agentur-mit-12-websites",
      summary: "Wie Pixel & Pine alle Kundenentwürfe in einer einzigen Liste prüft.",
      body: [
        "Pixel & Pine ist eine Agentur mit drei Leuten in Leipzig. Sie betreut zwölf Websites: zwei Bäckereien, eine Zahnarztpraxis, einen Fahrradladen, ein Yogastudio und eine Handvoll Handwerksbetriebe.",
        "Jeder Kunde verbindet seine eigene KI. Manche nutzen ChatGPT, manche Claude, einer nutzt Gemini. Die Agentur sieht die KI-Konten nie und bezahlt auch nie dafür.",
        "Jeden Montag um neun öffnet Jan das Dashboard der Agentur. Alle neuen Entwürfe der zwölf Websites stehen in einer Liste, mit dem Namen des Kunden und der KI, die sie geschrieben hat. Er prüft die Fakten, korrigiert einen Link und schickt jeden Entwurf für das endgültige Ja an den Inhaber zurück.",
        "> Wir schreiben keine Beiträge mehr, wir redigieren sie. Unsere Kunden bekommen mehr, und wir haben wieder Zeit für Design.",
        "Die Regel ist auf jeder Website dieselbe: Die KI bereitet vor, ein Mensch entscheidet. Bei Pixel & Pine ist dieser Mensch meist der Kunde, und genau so soll es sein.",
      ],
    },
  ),
  story(
    "what-ai-sees",
    { category: "ai", tags: ["safety", "claude", "chatgpt", "gemini"], daysAgo: 18, cover: PHOTOS.developer },
    {
      title: "What your AI sees, and what it never sees",
      slug: "what-your-ai-sees",
      summary: "Roles, apps and the per-site menu, explained without jargon.",
      body: [
        "When you connect Claude, ChatGPT or Gemini to Orbita, your AI does not get a key to the whole house. It gets a menu: a short list of things it may do on your site, and nothing else.",
        "That menu is built fresh for every request. It depends on three things: which site it is, which apps are turned on, and the role of the person who connected the AI.",
        "* A writer's AI can draft posts and suggest photos | An editor's AI can also draft pages | Only an owner's AI can propose a new design",
        "## What it never sees",
        "Your AI never sees passwords, payment details, the list of users or another customer's site. It cannot publish, delete or change settings, because those tools are simply not on its menu.",
        "If you turn an app off, its tools disappear from the menu at once. Your AI does not need to be told; the next time it looks, they are gone.",
      ],
    },
    {
      title: "هوش مصنوعی شما چه می‌بیند و چه چیزی را هرگز نمی‌بیند",
      slug: "هوش-مصنوعی-شما-چه-می-بیند",
      summary: "نقش‌ها، اپ‌ها و منوی هر سایت، بدون اصطلاح فنی.",
      body: [
        "وقتی Claude، ChatGPT یا Gemini را به اوربیتا وصل می‌کنید، هوش مصنوعی کلید همه خانه را نمی‌گیرد. یک منو می‌گیرد: فهرستی کوتاه از کارهایی که در سایت شما اجازه دارد و نه بیشتر.",
        "این منو برای هر درخواست از نو ساخته می‌شود و به سه چیز بستگی دارد: کدام سایت است، کدام اپ‌ها روشن‌اند و نقش کسی که هوش مصنوعی را وصل کرده چیست.",
        "* هوش مصنوعی نویسنده می‌تواند پست پیش‌نویس کند و عکس پیشنهاد دهد | هوش مصنوعی ویراستار صفحه هم پیش‌نویس می‌کند | فقط هوش مصنوعی مالک می‌تواند طراحی تازه پیشنهاد دهد",
        "## چیزهایی که هرگز نمی‌بیند",
        "هوش مصنوعی شما هرگز رمزها، اطلاعات پرداخت، فهرست کاربران یا سایت مشتری دیگری را نمی‌بیند. نمی‌تواند منتشر یا حذف کند یا تنظیمات را تغییر دهد، چون این ابزارها اصلاً در منویش نیستند.",
        "اگر اپی را خاموش کنید، ابزارهایش همان لحظه از منو حذف می‌شوند. لازم نیست به هوش مصنوعی چیزی بگویید؛ دفعه بعد که نگاه کند، دیگر آنجا نیستند.",
      ],
    },
    {
      title: "Was Ihre KI sieht und was sie nie sieht",
      slug: "was-ihre-ki-sieht",
      summary: "Rollen, Apps und das Menü jeder Website, erklärt ohne Fachjargon.",
      body: [
        "Wenn Sie Claude, ChatGPT oder Gemini mit Orbita verbinden, bekommt Ihre KI keinen Schlüssel für das ganze Haus. Sie bekommt ein Menü: eine kurze Liste der Dinge, die sie auf Ihrer Website tun darf, und sonst nichts.",
        "Dieses Menü entsteht bei jeder Anfrage neu. Es hängt von drei Dingen ab: um welche Website es geht, welche Apps eingeschaltet sind und welche Rolle die Person hat, die die KI verbunden hat.",
        "* Die KI eines Autors kann Beiträge entwerfen und Fotos vorschlagen | Die KI eines Redakteurs kann auch Seiten entwerfen | Nur die KI eines Inhabers kann ein neues Design vorschlagen",
        "## Was sie nie sieht",
        "Ihre KI sieht niemals Passwörter, Zahlungsdaten, die Benutzerliste oder die Website anderer Kunden. Sie kann nichts veröffentlichen, löschen oder an den Einstellungen ändern, denn diese Werkzeuge stehen gar nicht in ihrem Menü.",
        "Wenn Sie eine App ausschalten, verschwinden deren Werkzeuge sofort aus dem Menü. Sie müssen Ihrer KI nichts sagen: Wenn sie das nächste Mal nachsieht, sind sie weg.",
      ],
    },
  ),
];
