import type { SampleCategory, SamplePost, SampleTag } from "@pagewell/core/sandbox";
import { story } from "./parts.js";
import { PHOTOS } from "./personal.photos.js";

// Sam's notes: walks, books, gear and thoughts. The Lake Constance
// note in full: personal.posts.lake.ts; older notes: personal.posts.more.ts.

const category = (
  key: string,
  icon: SampleCategory["icon"],
  color: SampleCategory["color"],
  en: [string, string],
  fa: [string, string, string],
  de: [string, string, string],
): SampleCategory => ({
  key,
  icon,
  color,
  t: {
    en: { name: en[0], slug: key, description: en[1] },
    fa: { name: fa[0], slug: fa[1], description: fa[2] },
    de: { name: de[0], slug: de[1], description: de[2] },
  },
});

export const PERSONAL_CATEGORIES: SampleCategory[] = [
  category(
    "walks",
    "leaf",
    "mint",
    ["Walks", "Routes I walked in Germany, with honest notes."],
    ["مسیرها", "مسیرها", "مسیرهایی که در آلمان رفته‌ام، با یادداشت‌های صادقانه."],
    ["Wandern", "wandern", "Routen, die ich in Deutschland gegangen bin, mit ehrlichen Notizen."],
  ),
  category(
    "books",
    "school",
    "violet",
    ["Books", "What I read, in Persian and in English."],
    ["کتاب‌ها", "کتاب-ها", "آنچه می‌خوانم، به فارسی و انگلیسی."],
    ["Lesen", "lesen", "Was ich lese, auf Persisch und auf Englisch."],
  ),
  category(
    "gear",
    "work",
    "sun",
    ["Gear", "What I carry, and what I left at home."],
    ["وسایل", "وسایل", "آنچه همراه می‌برم و آنچه در خانه ماند."],
    ["Ausrüstung", "ausruestung", "Was ich trage und was zu Hause geblieben ist."],
  ),
  category(
    "thoughts",
    "cloud",
    "sky",
    ["Thoughts", "The small thoughts between walks and books."],
    ["فکرها", "فکرها", "فکرهای کوچک میان راه و کتاب."],
    ["Gedanken", "gedanken", "Die kleinen Gedanken zwischen Wandern und Büchern."],
  ),
];

const tag = (key: string, en: string, fa: string, de: [string, string]) => ({
  key,
  t: {
    en: { name: en, slug: key },
    fa: { name: fa, slug: fa.replace(/[ ‌]/g, "-") },
    de: { name: de[0], slug: de[1] },
  },
});

export const PERSONAL_TAGS: SampleTag[] = [
  tag("lake-constance", "Lake Constance", "دریاچه کنستانس", ["Bodensee", "bodensee"]),
  tag("multi-day", "Multi-day", "چندروزه", ["Mehrtagestour", "mehrtagestour"]),
  tag("easy-walks", "Easy walks", "مسیر آسان", ["Leichte Touren", "leichte-touren"]),
  tag("black-forest", "Black Forest", "جنگل سیاه", ["Schwarzwald", "schwarzwald"]),
  tag("poetry", "Poetry", "شعر", ["Gedichte", "gedichte"]),
  tag("lists", "Lists", "فهرست", ["Listen", "listen"]),
];

export const PERSONAL_POSTS: SamplePost[] = [
  story(
    "packing",
    { category: "gear", tags: ["lists", "multi-day"], daysAgo: 8, cover: PHOTOS.desk },
    {
      title: "What I pack for a three-day walk",
      slug: "packing-three-day-walk",
      summary: "Seven kilos, one paper map, two books (one is always too many).",
      body: [
        "After ten years of carrying too much, my pack for three days with guesthouses weighs seven kilos with water. Here is everything in it.",
        "## Always",
        "* Rain jacket, 320 g | Warm layer, 380 g | Paper map and compass, 120 g | First aid and blister plasters, 210 g | Water bottle, 1 litre",
        "## For the evenings",
        "* One shirt for dinner | Light sandals | Notebook and two pencils | Two books",
        "> The rule I never keep: if you did not use it on the last walk, leave it at home.",
        "The books are the heaviest thing, 640 g together. I know. I take them anyway.",
      ],
    },
    {
      title: "برای پیاده‌روی سه‌روزه چه برمی‌دارم",
      slug: "وسایل-پیاده-روی-سه-روزه",
      summary: "هفت کیلو، یک نقشه کاغذی، دو کتاب (یکی همیشه زیادی است).",
      body: [
        "بعد از ده سال بیش از اندازه بار بردن، کوله‌ام برای سه روز با مهمان‌خانه، با آب، هفت کیلو است. همه چیزهایی که در آن است:",
        "## همیشه",
        "* بارانی، ۳۲۰ گرم | لباس گرم، ۳۸۰ گرم | نقشه کاغذی و قطب‌نما، ۱۲۰ گرم | کمک‌های اولیه و چسب تاول، ۲۱۰ گرم | بطری آب، ۱ لیتر",
        "## برای شب‌ها",
        "* یک پیراهن برای شام | صندل سبک | دفترچه و دو مداد | دو کتاب",
        "> قانونی که هیچ‌وقت رعایتش نمی‌کنم: اگر در پیاده‌روی قبلی استفاده‌اش نکردی، در خانه بگذارش.",
        "کتاب‌ها سنگین‌ترین چیزند، روی هم ۶۴۰ گرم. می‌دانم. باز هم می‌برمشان.",
      ],
    },
    {
      title: "Was ich für drei Tage Wandern einpacke",
      slug: "packliste-drei-tage-wandern",
      summary: "Sieben Kilo, eine Papierkarte, zwei Bücher (eins ist immer zu viel).",
      body: [
        "Zehn Jahre lang habe ich zu viel getragen. Heute wiegt mein Rucksack für drei Tage mit Pensionen sieben Kilo, Wasser inklusive. Hier ist alles, was drin ist.",
        "## Immer dabei",
        "* Regenjacke, 320 g | Warme Schicht, 380 g | Papierkarte und Kompass, 120 g | Erste Hilfe und Blasenpflaster, 210 g | Wasserflasche, 1 Liter",
        "## Für die Abende",
        "* Ein Hemd fürs Abendessen | Leichte Sandalen | Notizbuch und zwei Bleistifte | Zwei Bücher",
        "> Die Regel, an die ich mich nie halte: Was du auf der letzten Wanderung nicht gebraucht hast, bleibt zu Hause.",
        "Die Bücher sind das Schwerste, zusammen 640 g. Ich weiß. Ich nehme sie trotzdem mit.",
      ],
    },
  ),
  story(
    "feldberg",
    { category: "walks", tags: ["black-forest"], daysAgo: 22, cover: PHOTOS.hiker },
    {
      title: "Rain on the Feldberg",
      slug: "rain-on-the-feldberg",
      summary: "We turned back 200 metres before the top. It was the best decision of the year.",
      body: [
        "The Feldberg is the highest mountain in the Black Forest, 1,493 metres. On a clear day you see the Alps from the top. On the day we went, we saw our own boots.",
        "The forecast said showers after three. At one o’clock the fog came up the valley from Todtnau and the wind turned cold. Mahsa looked at me, I looked at the map.",
        "> A summit is always there next week. Your fingers might not be.",
        "We went down the same path, had soup at the hut by the Feldsee and watched the rain from a dry window. I have never enjoyed not reaching a top so much.",
        "## If you go",
        "* Start early, before the clouds build up | Check the weather at the Feldberg station, not in Freiburg | The loop from Feldberg-Pass is 14 km with 620 m of climb",
      ],
    },
    {
      title: "باران روی فلدبرگ",
      slug: "باران-روی-فلدبرگ",
      summary: "۲۰۰ متر مانده به قله برگشتیم. بهترین تصمیم امسال بود.",
      body: [
        "فلدبرگ بلندترین کوه جنگل سیاه است، ۱۴۹۳ متر. در روز صاف از بالایش آلپ پیداست. روزی که ما رفتیم، فقط کفش‌های خودمان را دیدیم.",
        "پیش‌بینی گفته بود از ساعت سه رگبار. ساعت یک، مه از دره تودناو بالا آمد و باد سرد شد. مهسا به من نگاه کرد و من به نقشه.",
        "> قله هفته بعد هم سر جایش است. انگشت‌هایتان شاید نه.",
        "از همان راه پایین آمدیم، در کلبه کنار فلدزه سوپ خوردیم و باران را از پشت پنجره‌ای خشک تماشا کردیم. هیچ‌وقت از نرسیدن به قله این‌قدر لذت نبرده بودم.",
        "## اگر می‌روید",
        "* زود راه بیفتید، پیش از آنکه ابرها جمع شوند | هوا را از ایستگاه فلدبرگ ببینید، نه از فرایبورگ | مسیر حلقوی از گردنه فلدبرگ ۱۴ کیلومتر است با ۶۲۰ متر صعود",
      ],
    },
    {
      title: "Regen am Feldberg",
      slug: "regen-am-feldberg",
      summary: "200 Meter vor dem Gipfel sind wir umgekehrt. Es war die beste Entscheidung des Jahres.",
      body: [
        "Der Feldberg ist der höchste Berg im Schwarzwald, 1.493 Meter. An klaren Tagen siehst du von oben die Alpen. An unserem Tag sahen wir unsere eigenen Schuhe.",
        "Die Vorhersage sprach von Schauern ab drei. Um eins zog der Nebel von Todtnau das Tal herauf, und der Wind wurde kalt. Mahsa sah mich an, ich sah auf die Karte.",
        "> Ein Gipfel ist nächste Woche auch noch da. Deine Finger vielleicht nicht.",
        "Wir gingen denselben Weg hinunter, aßen Suppe in der Hütte am Feldsee und schauten dem Regen durch ein trockenes Fenster zu. Noch nie habe ich es so genossen, nicht oben anzukommen.",
        "## Wenn du hingehst",
        "* Geh früh los, bevor sich die Wolken auftürmen | Schau aufs Wetter der Station Feldberg, nicht auf das in Freiburg | Die Runde ab Feldberg-Pass hat 14 km und 620 m Aufstieg",
      ],
    },
  ),
  story(
    "five-books",
    { category: "books", tags: ["lists", "poetry"], daysAgo: 36, cover: PHOTOS.books },
    {
      title: "Five books that made me want to walk",
      slug: "five-books-walking",
      summary: "From Nan Shepherd to Sohrab Sepehri, with one surprise.",
      body: [
        "People ask me how I started walking. The honest answer: I read my way into it.",
        "* The Living Mountain, Nan Shepherd | Hesht Ketab, Sohrab Sepehri | Wanderlust, Rebecca Solnit | A Time of Gifts, Patrick Leigh Fermor | Safarnameh, Naser Khosrow",
        "The surprise is the last one. Naser Khosrow walked and rode from Khorasan to Cairo and back almost a thousand years ago, and his diary still reads like a letter from a friend.",
        "> “Wash your eyes, and see differently.” — Sohrab Sepehri",
        "If you read only one: The Living Mountain. It is short, and it changes how you look at every hill.",
      ],
    },
    {
      title: "پنج کتابی که مرا به راه رفتن انداخت",
      slug: "پنج-کتاب-راه-رفتن",
      summary: "از نن شپرد تا سهراب سپهری، با یک غافلگیری.",
      body: [
        "از من می‌پرسند چطور پیاده‌روی را شروع کردم. جواب صادقانه: با خواندن به آن رسیدم.",
        "* کوه زنده، نن شپرد | هشت کتاب، سهراب سپهری | میل به راه، ربکا سولنیت | روزگار هدیه‌ها، پاتریک لی فرمور | سفرنامه، ناصرخسرو",
        "غافلگیری آخری است. ناصرخسرو نزدیک هزار سال پیش، پیاده و سواره از خراسان تا قاهره رفت و برگشت، و سفرنامه‌اش هنوز مثل نامه یک دوست خوانده می‌شود.",
        "> «چشم‌ها را باید شست، جور دیگر باید دید.» — سهراب سپهری",
        "اگر فقط یکی را می‌خوانید: کوه زنده. کوتاه است و نگاهتان را به هر تپه‌ای عوض می‌کند.",
      ],
    },
    {
      title: "Fünf Bücher, die mir Lust aufs Wandern gemacht haben",
      slug: "fuenf-buecher-zum-wandern",
      summary: "Von Nan Shepherd bis Sohrab Sepehri, mit einer Überraschung.",
      body: [
        "Oft werde ich gefragt, wie ich zum Wandern gekommen bin. Die ehrliche Antwort: durchs Lesen.",
        "* Der lebende Berg, Nan Shepherd | Hesht Ketab, Sohrab Sepehri | Wanderlust, Rebecca Solnit | Die Zeit der Gaben, Patrick Leigh Fermor | Safarnameh, Naser Khosrow",
        "Die Überraschung ist das letzte. Naser Khosrow zog vor fast tausend Jahren zu Fuß und im Sattel von Chorasan nach Kairo und zurück, und sein Tagebuch liest sich noch immer wie der Brief eines Freundes.",
        "> „Wasch dir die Augen und sieh anders.“ — Sohrab Sepehri",
        "Wenn du nur eins liest: Der lebende Berg. Es ist kurz und verändert deinen Blick auf jeden Hügel.",
      ],
    },
  ),
  story(
    "alone",
    { category: "thoughts", tags: ["multi-day"], daysAgo: 50, cover: PHOTOS.hiker },
    {
      title: "Walking alone, not lonely",
      slug: "walking-alone-not-lonely",
      summary: "Small things I learned from twelve days on my own on the Rheinsteig.",
      body: [
        "In June I walked the Rheinsteig from Bonn to Wiesbaden alone: 320 km, twelve days, more vineyards than I can count.",
        "## What I learned",
        "* The first two days are the hardest; after that the silence becomes company | Say hello to everyone: in the Rhine valley people say it back | Eat lunch at noon, even when you are not hungry | Write one page every evening, even if it is only the weather",
        "> Alone on a path is not the same as alone in a flat.",
        "On the Loreley rock, on day nine, an old couple from Koblenz shared their thermos of coffee with me. We talked for an hour about their son in Lisbon. That was the best hour of the walk.",
      ],
    },
    {
      title: "تنها راه رفتن، نه تنهایی",
      slug: "تنها-راه-رفتن",
      summary: "چیزهای کوچکی که از دوازده روز تنها در راینشتایگ یاد گرفتم.",
      body: [
        "خرداد، راینشتایگ را از بن تا ویسبادن تنها رفتم: ۳۲۰ کیلومتر، دوازده روز، و بیشتر از آنچه بشمارم تاکستان.",
        "## چه یاد گرفتم",
        "* دو روز اول سخت‌ترین‌اند؛ بعد سکوت همراهت می‌شود | به همه سلام کن: در دره راین جواب می‌دهند | ظهر ناهار بخور، حتی اگر گرسنه نیستی | هر شب یک صفحه بنویس، حتی اگر فقط درباره هوا باشد",
        "> تنها در راه، با تنها در آپارتمان فرق دارد.",
        "روز نهم، روی صخره لورلای، زن و شوهری پیر از کوبلنتس قهوه فلاسکشان را با من قسمت کردند. یک ساعت درباره پسرشان که در لیسبون است حرف زدیم. بهترین ساعت آن سفر بود.",
      ],
    },
    {
      title: "Allein wandern, nicht einsam",
      slug: "allein-wandern-nicht-einsam",
      summary: "Kleine Dinge, die ich in zwölf Tagen allein auf dem Rheinsteig gelernt habe.",
      body: [
        "Im Juni bin ich den Rheinsteig von Bonn nach Wiesbaden allein gegangen: 320 km, zwölf Tage, mehr Weinberge, als ich zählen kann.",
        "## Was ich gelernt habe",
        "* Die ersten zwei Tage sind die schwersten; danach leistet dir die Stille Gesellschaft | Grüß alle: Im Rheintal grüßen die Leute zurück | Iss mittags um zwölf, auch wenn du keinen Hunger hast | Schreib jeden Abend eine Seite, auch wenn es nur ums Wetter geht",
        "> Allein auf einem Weg ist etwas anderes als allein in einer Wohnung.",
        "Am neunten Tag, auf dem Loreleyfelsen, teilte ein altes Paar aus Koblenz seine Thermoskanne Kaffee mit mir. Wir redeten eine Stunde lang über ihren Sohn in Lissabon. Das war die schönste Stunde der ganzen Wanderung.",
      ],
    },
  ),
];
