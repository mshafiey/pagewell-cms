import type { SamplePost } from "@pagewell/core/sandbox";
import { PHOTOS } from "./company.photos.js";
import { goodBad } from "./company.posts.parts.js";
import { box, checks, code, details, docOf, h2, p, product } from "./parts.js";

// Two more Orbita posts with post parts: a connect guide and the shop app with a product card.

export const CONNECT_POST: SamplePost = {
  key: "connect-ai",
  category: "guides",
  tags: ["claude", "chatgpt", "gemini"],
  daysAgo: 12,
  cover: PHOTOS.developer,
  t: {
    en: {
      title: "Connect Claude, ChatGPT or Gemini to your site in one minute",
      slug: "connect-your-ai",
      summary: "A step-by-step guide for Claude, ChatGPT and Gemini. No new account, no code.",
      body: docOf(
        p(
          "Connecting your AI to Orbita takes about a minute. You copy one link from your admin, paste it into your AI app and sign in once. That is all.",
        ),
        box(
          "info",
          "Before you start",
          "You need an Orbita site and an account with Claude, ChatGPT or Gemini.",
          "Sign in to Orbita as the person whose role the AI should use.",
        ),
        checks(
          "Open Settings → Your AI in the Orbita admin",
          "Copy your site's link",
          "Add it as a connector in your AI app",
          "Sign in to Orbita when your AI asks",
          "Ask your AI: “What can you do on my site?”",
        ),
        p("Your site's link looks like this:"),
        code("https://your-shop.example/mcp"),
        h2("In your AI app"),
        details(
          "Claude",
          "Open Settings, then Connectors, and add a custom connector with your site's link. Claude asks you to sign in, then lists your site's tools.",
        ),
        details(
          "ChatGPT",
          "Open Settings, then Connectors, and create a new connector with the link. Turn it on in a chat from the tools menu.",
        ),
        details(
          "Gemini",
          "Add your site's link where Gemini lets you connect outside tools, then sign in to Orbita when the window opens.",
        ),
        p(
          "If your AI answers with a short list of drafts it can prepare, you are done. Try it: ask for a post about this week's news and look for it under Drafts.",
        ),
      ),
    },
    fa: {
      title: "اتصال Claude، ChatGPT یا Gemini به سایت در یک دقیقه",
      slug: "اتصال-هوش-مصنوعی",
      summary: "راهنمای قدم‌به‌قدم برای Claude، ChatGPT و Gemini. بدون حساب تازه، بدون کد.",
      body: docOf(
        p(
          "وصل کردن هوش مصنوعی به اوربیتا حدود یک دقیقه طول می‌کشد. یک پیوند را از پنل کپی می‌کنید، در اپ هوش مصنوعی می‌گذارید و یک بار وارد می‌شوید. همین.",
        ),
        box(
          "info",
          "پیش از شروع",
          "یک سایت اوربیتا و حسابی در Claude، ChatGPT یا Gemini لازم دارید.",
          "با حساب کسی وارد اوربیتا شوید که هوش مصنوعی باید با نقش او کار کند.",
        ),
        checks(
          "در پنل اوربیتا به تنظیمات ← هوش مصنوعی شما بروید",
          "پیوند سایتتان را کپی کنید",
          "آن را در اپ هوش مصنوعی به‌عنوان اتصال تازه اضافه کنید",
          "وقتی هوش مصنوعی خواست، وارد اوربیتا شوید",
          "از هوش مصنوعی بپرسید: «در سایت من چه کارهایی می‌توانی بکنی؟»",
        ),
        p("پیوند سایت شما چیزی شبیه این است:"),
        code("https://your-shop.example/mcp"),
        h2("در اپ هوش مصنوعی"),
        details(
          "Claude",
          "تنظیمات را باز کنید، بعد بخش اتصال‌ها، و یک اتصال سفارشی با پیوند سایتتان اضافه کنید. Claude از شما می‌خواهد وارد شوید و بعد ابزارهای سایت را فهرست می‌کند.",
        ),
        details(
          "ChatGPT",
          "تنظیمات را باز کنید، بعد بخش اتصال‌ها، و با پیوند یک اتصال تازه بسازید. در گفتگو آن را از منوی ابزارها روشن کنید.",
        ),
        details(
          "Gemini",
          "پیوند سایت را جایی بگذارید که Gemini اجازه اتصال ابزار بیرونی می‌دهد و وقتی پنجره باز شد وارد اوربیتا شوید.",
        ),
        p(
          "اگر هوش مصنوعی با فهرستی کوتاه از پیش‌نویس‌هایی که می‌تواند آماده کند جواب داد، کار تمام است. امتحانش کنید: پستی درباره خبرهای این هفته بخواهید و آن را در بخش پیش‌نویس‌ها پیدا کنید.",
        ),
      ),
    },
    de: {
      title: "Claude, ChatGPT oder Gemini in einer Minute mit Ihrer Website verbinden",
      slug: "ki-verbinden",
      summary:
        "Eine Schritt-für-Schritt-Anleitung für Claude, ChatGPT und Gemini. Ohne neues Konto, ohne Code.",
      body: docOf(
        p(
          "Ihre KI mit Orbita zu verbinden dauert etwa eine Minute. Sie kopieren einen Link aus Ihrem Adminbereich, fügen ihn in Ihre KI-App ein und melden sich einmal an. Das ist alles.",
        ),
        box(
          "info",
          "Bevor Sie anfangen",
          "Sie brauchen eine Orbita-Website und ein Konto bei Claude, ChatGPT oder Gemini.",
          "Melden Sie sich bei Orbita als die Person an, deren Rolle die KI nutzen soll.",
        ),
        checks(
          "Öffnen Sie im Orbita-Adminbereich Einstellungen → Ihre KI",
          "Kopieren Sie den Link Ihrer Website",
          "Fügen Sie ihn in Ihrer KI-App als Connector hinzu",
          "Melden Sie sich bei Orbita an, wenn Ihre KI Sie darum bittet",
          "Fragen Sie Ihre KI: „Was kannst du auf meiner Website tun?“",
        ),
        p("Der Link Ihrer Website sieht so aus:"),
        code("https://your-shop.example/mcp"),
        h2("In Ihrer KI-App"),
        details(
          "Claude",
          "Öffnen Sie die Einstellungen, dann Connectors, und fügen Sie einen eigenen Connector mit dem Link Ihrer Website hinzu. Claude bittet Sie, sich anzumelden, und listet dann die Werkzeuge Ihrer Website auf.",
        ),
        details(
          "ChatGPT",
          "Öffnen Sie die Einstellungen, dann Connectors, und erstellen Sie mit dem Link einen neuen Connector. Schalten Sie ihn in einem Chat über das Werkzeugmenü ein.",
        ),
        details(
          "Gemini",
          "Fügen Sie den Link Ihrer Website dort ein, wo Gemini externe Werkzeuge verbinden lässt, und melden Sie sich bei Orbita an, sobald sich das Fenster öffnet.",
        ),
        p(
          "Wenn Ihre KI mit einer kurzen Liste von Entwürfen antwortet, die sie vorbereiten kann, sind Sie fertig. Probieren Sie es aus: Bitten Sie um einen Beitrag über die Neuigkeiten dieser Woche und sehen Sie unter Entwürfe nach.",
        ),
      ),
    },
  },
};

export const SHOP_APP_POST: SamplePost = {
  key: "shop-app",
  category: "product",
  tags: ["apps", "small-business"],
  daysAgo: 24,
  cover: PHOTOS.teamwork,
  t: {
    en: {
      title: "The shop app: your AI drafts products, you set them live",
      slug: "the-shop-app",
      summary: "Product pages with prices, photos and stock, prepared from one short message.",
      body: docOf(
        p(
          "The shop app is the most requested app we have ever built. Turn it on, and your AI learns three new tools: draft a product, update a price and mark something as sold out.",
        ),
        p(
          "Harbour Café tried it first. Lena now writes “new beans from Ethiopia, 250 g, €9.50, light roast” and gets back a complete product page, in both languages, with a photo request for the bag.",
        ),
        box(
          "facts",
          "What the shop app adds",
          "+3 tools for your AI",
          "Products stay drafts until a person approves",
          "Stock and prices change only after your OK",
        ),
        p("Here is how a drafted product looks once you approve it:"),
        product("Harbour blend, light roast, 250 g", "€9.50", "/en/features/"),
        h2("A good product text"),
        goodBad(
          "“Light and fruity, with notes of apricot. Roasted in Hamburg every Tuesday.”",
          "“The best coffee you will ever taste. Buy now!”",
        ),
        p(
          "Your brand voice applies here too, so the shop sounds like the rest of your site. Turn the app off at any time and its tools disappear from your AI's menu at once.",
        ),
      ),
    },
    fa: {
      title: "اپ فروشگاه: هوش مصنوعی محصول را پیش‌نویس می‌کند، شما منتشر می‌کنید",
      slug: "اپ-فروشگاه",
      summary: "صفحه محصول با قیمت، عکس و موجودی، از روی یک پیام کوتاه.",
      body: docOf(
        p(
          "اپ فروشگاه پرطرفدارترین اپی است که تا امروز ساخته‌ایم. روشنش کنید تا هوش مصنوعی سه ابزار تازه یاد بگیرد: پیش‌نویس محصول، تغییر قیمت و علامت‌زدن کالای تمام‌شده.",
        ),
        p(
          "کافه بندر اول امتحانش کرد. لنا حالا می‌نویسد «دانه تازه از اتیوپی، ۲۵۰ گرم، ۹٫۵۰ یورو، برشته روشن» و یک صفحه محصول کامل به دو زبان، همراه درخواست عکس بسته، تحویل می‌گیرد.",
        ),
        box(
          "facts",
          "اپ فروشگاه چه اضافه می‌کند",
          "۳ ابزار تازه برای هوش مصنوعی شما",
          "محصول تا تأیید یک آدم پیش‌نویس می‌ماند",
          "موجودی و قیمت فقط بعد از تأیید شما تغییر می‌کند",
        ),
        p("محصول پیش‌نویس‌شده بعد از تأیید این‌طور دیده می‌شود:"),
        product("ترکیب بندر، برشته روشن، ۲۵۰ گرم", "۹٫۵۰ یورو", "/fa/امکانات/"),
        h2("یک متن خوب برای محصول"),
        goodBad(
          "«سبک و میوه‌ای، با طعم زردآلو. هر سه‌شنبه در هامبورگ برشته می‌شود.»",
          "«بهترین قهوه‌ای که در عمرتان می‌چشید. همین حالا بخرید!»",
        ),
        p(
          "لحن برند اینجا هم رعایت می‌شود تا فروشگاه شبیه بقیه سایتتان باشد. هر وقت اپ را خاموش کنید، ابزارهایش همان لحظه از منوی هوش مصنوعی حذف می‌شوند.",
        ),
      ),
    },
    de: {
      title: "Die Shop-App: Ihre KI entwirft Produkte, Sie stellen sie online",
      slug: "die-shop-app",
      summary: "Produktseiten mit Preisen, Fotos und Bestand, vorbereitet aus einer kurzen Nachricht.",
      body: docOf(
        p(
          "Keine App wurde bei uns je so oft gewünscht wie die Shop-App. Schalten Sie sie ein, und Ihre KI lernt drei neue Werkzeuge: ein Produkt entwerfen, einen Preis ändern und etwas als ausverkauft markieren.",
        ),
        p(
          "Das Hafencafé hat sie als Erstes ausprobiert. Lena schreibt jetzt „neue Bohnen aus Äthiopien, 250 g, 9,50 €, helle Röstung“ und bekommt eine komplette Produktseite in beiden Sprachen zurück, samt der Bitte um ein Foto der Packung.",
        ),
        box(
          "facts",
          "Was die Shop-App mitbringt",
          "+3 Werkzeuge für Ihre KI",
          "Produkte bleiben Entwürfe, bis ein Mensch sie freigibt",
          "Bestand und Preise ändern sich erst nach Ihrem OK",
        ),
        p("So sieht ein entworfenes Produkt aus, sobald Sie es freigeben:"),
        product("Hafenmischung, helle Röstung, 250 g", "9,50 €", "/de/funktionen/"),
        h2("Ein guter Produkttext"),
        goodBad(
          "„Leicht und fruchtig, mit Noten von Aprikose. Jeden Dienstag in Hamburg geröstet.“",
          "„Der beste Kaffee, den Sie je trinken werden. Jetzt kaufen!“",
        ),
        p(
          "Ihre Markenstimme gilt auch hier, damit der Shop wie der Rest Ihrer Website klingt. Schalten Sie die App jederzeit aus, und ihre Werkzeuge verschwinden sofort aus dem Menü Ihrer KI.",
        ),
      ),
    },
  },
};
