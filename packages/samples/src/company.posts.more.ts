import type { SamplePost } from "@pagewell/core/sandbox";
import { PHOTOS } from "./company.photos.js";
import { story } from "./parts.js";

// More Orbita blog posts.

export const COMPANY_MORE_POSTS: SamplePost[] = [
  story(
    "free-plan",
    { category: "guides", tags: ["cloudflare", "small-business"], daysAgo: 21, cover: PHOTOS.office },
    {
      title: "Is the Cloudflare free plan enough for a real business?",
      slug: "is-the-free-plan-enough",
      summary: "What fits inside the free limits, what does not, and how to tell before you start.",
      body: [
        "Orbita runs on your own Cloudflare account, and for most small businesses the free plan is all it needs. We get asked about this every week, so here is the honest answer.",
        "A page on your site is built at the edge, close to the visitor, and then kept in a cache until you publish something new. Most visits never reach the database at all.",
        "## What fits easily",
        "A café, a shop, a practice or a studio with a few thousand visitors a day, a blog in two languages, a contact form and a photo library of a few hundred pictures.",
        "## When to think again",
        "If you sell hundreds of products every hour or expect a flood of visitors from television, talk to us first. You can move to a paid Cloudflare plan at any time, and nothing on your site changes.",
      ],
    },
    {
      title: "پلن رایگان کلادفلر برای یک کسب‌وکار واقعی کافی است؟",
      slug: "پلن-رایگان-کافی-است",
      summary: "چه چیزهایی در محدوده رایگان جا می‌شوند، چه چیزهایی نه، و چطور پیش از شروع بفهمید.",
      body: [
        "اوربیتا روی حساب کلادفلر خود شما اجرا می‌شود و برای بیشتر کسب‌وکارهای کوچک، پلن رایگان همه نیازش است. هر هفته این را از ما می‌پرسند، پس جواب صادقانه این است.",
        "هر صفحه سایت شما در لبه شبکه و نزدیک بازدیدکننده ساخته می‌شود و تا وقتی چیز تازه‌ای منتشر نکنید در حافظه می‌ماند. بیشتر بازدیدها اصلاً به پایگاه داده نمی‌رسند.",
        "## چه چیزهایی راحت جا می‌شوند",
        "یک کافه، مغازه، مطب یا استودیو با چند هزار بازدید در روز، وبلاگی به دو زبان، فرم تماس و کتابخانه‌ای با چند صد عکس.",
        "## کی باید دوباره فکر کنید",
        "اگر هر ساعت صدها محصول می‌فروشید یا منتظر سیل بازدید از تلویزیون هستید، اول با ما حرف بزنید. هر وقت بخواهید می‌توانید به پلن پولی کلادفلر بروید و هیچ چیز در سایتتان تغییر نمی‌کند.",
      ],
    },
    {
      title: "Reicht der kostenlose Cloudflare-Tarif für ein echtes Unternehmen?",
      slug: "reicht-der-kostenlose-tarif",
      summary: "Was in die kostenlosen Grenzen passt, was nicht, und wie Sie es vor dem Start erkennen.",
      body: [
        "Orbita läuft auf Ihrem eigenen Cloudflare-Konto, und für die meisten kleinen Unternehmen genügt der kostenlose Tarif völlig. Danach werden wir jede Woche gefragt, hier ist also die ehrliche Antwort.",
        "Eine Seite Ihrer Website entsteht am Netzwerkrand, nah beim Besucher, und bleibt dann im Cache, bis Sie etwas Neues veröffentlichen. Die meisten Besuche erreichen die Datenbank gar nicht.",
        "## Was problemlos passt",
        "Ein Café, ein Laden, eine Praxis oder ein Studio mit ein paar Tausend Besuchern am Tag, ein Blog in zwei Sprachen, ein Kontaktformular und eine Fotobibliothek mit einigen Hundert Bildern.",
        "## Wann Sie noch einmal nachdenken sollten",
        "Wenn Sie jede Stunde Hunderte Produkte verkaufen oder nach einem Fernsehbeitrag einen Ansturm erwarten, sprechen Sie zuerst mit uns. Sie können jederzeit in einen bezahlten Cloudflare-Tarif wechseln, und an Ihrer Website ändert sich nichts.",
      ],
    },
  ),
  story(
    "photos-safely",
    { category: "ai", tags: ["safety", "gemini"], daysAgo: 27, cover: PHOTOS.openSign },
    {
      title: "How your AI adds photos without a password",
      slug: "how-your-ai-adds-photos",
      summary: "One-time upload links, checked files and a library that stays tidy.",
      body: [
        "Photos are the hardest part of any website. Your AI can describe a new dish beautifully, but someone still has to get the picture from the phone into the site.",
        "When your AI wants to add a photo, it asks Orbita for a one-time upload link. The link works for fifteen minutes, for one file, and only for the site it was made for.",
        "Before the photo reaches your library it is checked: is it really an image, is it a sensible size, does it carry hidden location data? Then it is resized for phones and computers.",
        "> The AI never holds a key to your media library. It holds a ticket for one photo, and the ticket expires.",
        "The new photo arrives as part of a draft, with alt text in both languages already written. You see it, keep it or throw it away.",
      ],
    },
    {
      title: "هوش مصنوعی شما چطور بدون رمز عکس اضافه می‌کند",
      slug: "اضافه-کردن-عکس-بدون-رمز",
      summary: "پیوند بارگذاری یک‌بار مصرف، فایل بررسی‌شده و کتابخانه‌ای که مرتب می‌ماند.",
      body: [
        "عکس سخت‌ترین بخش هر سایت است. هوش مصنوعی شما می‌تواند یک غذای تازه را زیبا توصیف کند، اما باز کسی باید عکس را از گوشی به سایت برساند.",
        "وقتی هوش مصنوعی می‌خواهد عکسی اضافه کند، از اوربیتا یک پیوند بارگذاری یک‌بار مصرف می‌گیرد. این پیوند پانزده دقیقه، برای یک فایل و فقط برای همان سایت کار می‌کند.",
        "پیش از رسیدن عکس به کتابخانه، بررسی می‌شود: واقعاً تصویر است؟ اندازه‌اش معقول است؟ اطلاعات پنهان مکان در آن هست؟ بعد برای گوشی و رایانه کوچک می‌شود.",
        "> هوش مصنوعی هرگز کلید کتابخانه رسانه شما را ندارد. فقط بلیتی برای یک عکس دارد و آن بلیت هم باطل می‌شود.",
        "عکس تازه به‌عنوان بخشی از یک پیش‌نویس می‌رسد و متن جایگزینش به هر دو زبان نوشته شده است. آن را می‌بینید، نگه می‌دارید یا کنار می‌گذارید.",
      ],
    },
    {
      title: "Wie Ihre KI Fotos ohne Passwort hinzufügt",
      slug: "wie-ihre-ki-fotos-hinzufuegt",
      summary: "Einmal-Links zum Hochladen, geprüfte Dateien und eine Bibliothek, die ordentlich bleibt.",
      body: [
        "Fotos sind der schwierigste Teil jeder Website. Ihre KI kann ein neues Gericht wunderbar beschreiben, aber jemand muss das Bild trotzdem vom Handy auf die Website bringen.",
        "Wenn Ihre KI ein Foto hinzufügen möchte, bittet sie Orbita um einen Einmal-Link zum Hochladen. Der Link gilt fünfzehn Minuten, für eine Datei und nur für die Website, für die er erstellt wurde.",
        "Bevor das Foto in Ihre Bibliothek kommt, wird es geprüft: Ist es wirklich ein Bild, hat es eine sinnvolle Größe, enthält es versteckte Standortdaten? Danach wird es für Handys und Computer verkleinert.",
        "> Die KI hat nie einen Schlüssel zu Ihrer Mediathek. Sie hat ein Ticket für ein einziges Foto, und das Ticket läuft ab.",
        "Das neue Foto kommt als Teil eines Entwurfs an, der Alternativtext ist in beiden Sprachen schon geschrieben. Sie sehen es sich an und behalten oder verwerfen es.",
      ],
    },
  ),
  story(
    "two-languages",
    { category: "guides", tags: ["languages", "brand-voice"], daysAgo: 30, cover: PHOTOS.teamwork },
    {
      title: "One site, two languages: tips from our Persian customers",
      slug: "one-site-two-languages",
      summary: "Right-to-left layouts, Persian digits and a voice that works in both languages.",
      body: [
        "About a third of the sites on Orbita speak both English and Persian. That was the reason we built the platform right-to-left from the first day, not as an afterthought.",
        "Your AI writes each draft in both languages at once, but it does not simply translate. A good Persian post is often shorter and warmer than its English twin, and that is fine.",
        "* Write your brand voice twice, once per language | Ask for Persian digits in prose, Latin digits in prices if you like | Keep brand names as they are",
        "Dates follow the reader: the Persian page shows the solar calendar, the English page the usual one. You never have to convert anything by hand.",
        "Most of all, read the Persian draft aloud before you approve it. If it sounds like you talking to a customer at the counter, it is ready.",
      ],
    },
    {
      title: "یک سایت، دو زبان: نکته‌هایی از مشتری‌های فارسی‌زبان ما",
      slug: "یک-سایت-دو-زبان",
      summary: "چیدمان راست‌به‌چپ، عددهای فارسی و لحنی که در هر دو زبان جواب می‌دهد.",
      body: [
        "حدود یک‌سوم سایت‌های اوربیتا هم انگلیسی حرف می‌زنند و هم فارسی. به همین دلیل پلتفرم را از روز اول راست‌به‌چپ ساختیم، نه به‌عنوان وصله‌ای در آخر کار.",
        "هوش مصنوعی شما هر پیش‌نویس را هم‌زمان به دو زبان می‌نویسد، اما فقط ترجمه نمی‌کند. یک پست خوب فارسی اغلب کوتاه‌تر و گرم‌تر از همتای انگلیسی‌اش است و این اشکالی ندارد.",
        "* لحن برند را دو بار بنویسید، یک بار برای هر زبان | در متن عددهای فارسی بخواهید | نام برندها را همان‌طور که هست نگه دارید",
        "تاریخ‌ها با خواننده هماهنگ‌اند: صفحه فارسی تقویم خورشیدی را نشان می‌دهد و صفحه انگلیسی تقویم میلادی را. هرگز لازم نیست چیزی را با دست تبدیل کنید.",
        "از همه مهم‌تر، پیش از تأیید پیش‌نویس فارسی را بلند بخوانید. اگر شبیه حرف‌زدن خودتان با مشتری پشت پیشخوان است، آماده است.",
      ],
    },
    {
      title: "Eine Website, zwei Sprachen: Tipps unserer persischen Kunden",
      slug: "eine-website-zwei-sprachen",
      summary:
        "Layouts von rechts nach links, persische Ziffern und ein Ton, der in beiden Sprachen funktioniert.",
      body: [
        "Etwa ein Drittel der Websites auf Orbita spricht Englisch und Persisch. Deshalb haben wir die Plattform vom ersten Tag an auch für die Schreibrichtung von rechts nach links gebaut und nicht erst nachträglich.",
        "Ihre KI schreibt jeden Entwurf gleich in beiden Sprachen, aber sie übersetzt nicht einfach. Ein guter persischer Beitrag ist oft kürzer und herzlicher als sein englisches Gegenstück, und das ist in Ordnung.",
        "* Schreiben Sie Ihre Markenstimme zweimal, einmal pro Sprache | Verlangen Sie persische Ziffern im Text und, wenn Sie möchten, lateinische Ziffern bei Preisen | Lassen Sie Markennamen, wie sie sind",
        "Das Datum richtet sich nach dem Leser: Die persische Seite zeigt den Sonnenkalender, die englische den üblichen. Sie müssen nie etwas von Hand umrechnen.",
        "Vor allem aber: Lesen Sie den persischen Entwurf laut vor, bevor Sie ihn freigeben. Wenn er klingt, als sprächen Sie mit einem Kunden an der Theke, ist er fertig.",
      ],
    },
  ),
  story(
    "autumn-release",
    { category: "product", tags: ["apps", "chatgpt"], daysAgo: 33, cover: PHOTOS.developer },
    {
      title: "Autumn release: apps your AI can learn",
      slug: "autumn-release-apps",
      summary: "Shop, booking, newsletter, events and forms now teach your AI new tools.",
      body: [
        "Our autumn release is about apps. Until now your AI knew posts, pages and photos. From today every app you turn on brings its own small set of tools.",
        "Turn on the shop and your AI can draft a new product with a price and a photo. Turn on the newsletter and it can prepare the monthly email from your latest posts.",
        "As always, these are drafts. A product appears in the shop only after a person approves it, and a newsletter goes out only when someone presses Send.",
        "## Coming next",
        "We are working on a Telegram app, so you can talk to your site's AI from your phone, and on voice messages for busy hands in kitchens and workshops.",
      ],
    },
    {
      title: "نسخه پاییزی: اپ‌هایی که هوش مصنوعی یاد می‌گیرد",
      slug: "نسخه-پاییزی-اپ-ها",
      summary: "فروشگاه، رزرو، خبرنامه، رویداد و فرم حالا ابزارهای تازه به هوش مصنوعی شما یاد می‌دهند.",
      body: [
        "نسخه پاییزی ما درباره اپ‌هاست. تا امروز هوش مصنوعی شما پست، صفحه و عکس را می‌شناخت. از امروز هر اپی که روشن کنید مجموعه کوچکی از ابزارهای خودش را می‌آورد.",
        "فروشگاه را روشن کنید تا هوش مصنوعی بتواند محصول تازه را با قیمت و عکس پیش‌نویس کند. خبرنامه را روشن کنید تا ایمیل ماهانه را از آخرین پست‌هایتان آماده کند.",
        "مثل همیشه، این‌ها پیش‌نویس‌اند. محصول فقط بعد از تأیید یک آدم در فروشگاه دیده می‌شود و خبرنامه فقط وقتی فرستاده می‌شود که کسی دکمه ارسال را بزند.",
        "## در راه",
        "روی اپ تلگرام کار می‌کنیم تا بتوانید از گوشی با هوش مصنوعی سایتتان حرف بزنید، و روی پیام صوتی برای دست‌های پرمشغله در آشپزخانه و کارگاه.",
      ],
    },
    {
      title: "Herbst-Release: Apps, die Ihre KI lernen kann",
      slug: "herbst-release-apps",
      summary: "Shop, Buchung, Newsletter, Events und Formulare bringen Ihrer KI jetzt neue Werkzeuge bei.",
      body: [
        "In unserem Herbst-Release dreht sich alles um Apps. Bisher kannte Ihre KI Beiträge, Seiten und Fotos. Ab heute bringt jede App, die Sie einschalten, ihre eigenen kleinen Werkzeuge mit.",
        "Schalten Sie den Shop ein, und Ihre KI kann ein neues Produkt mit Preis und Foto entwerfen. Schalten Sie den Newsletter ein, und sie kann die monatliche E-Mail aus Ihren neuesten Beiträgen vorbereiten.",
        "Wie immer sind das Entwürfe. Ein Produkt erscheint erst im Shop, wenn ein Mensch es freigegeben hat, und ein Newsletter geht erst raus, wenn jemand auf Senden klickt.",
        "## Was als Nächstes kommt",
        "Wir arbeiten an einer Telegram-App, damit Sie vom Handy aus mit der KI Ihrer Website sprechen können, und an Sprachnachrichten für alle, die in Küche und Werkstatt die Hände voll haben.",
      ],
    },
  ),
];
