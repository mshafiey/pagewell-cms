import type { SamplePost } from "@pagewell/core/sandbox";
import { story } from "./parts.js";
import { PHOTOS } from "./personal.photos.js";

// Older notes of Sam: September and before.

export const PERSONAL_MORE_POSTS: SamplePost[] = [
  story(
    "ravenna",
    { category: "walks", tags: ["black-forest", "easy-walks"], daysAgo: 54, cover: PHOTOS.trail },
    {
      title: "The Ravenna gorge in autumn",
      slug: "ravenna-gorge-autumn",
      summary: "A short loop with waterfalls, a railway viaduct and a hut with very good soup.",
      body: [
        "The Ravenna gorge starts below the big railway viaduct at Höllental, 30 minutes by train from Freiburg. The loop is 9 km with 300 m of climb: easy, but wet and slippery after rain.",
        "Wooden steps and bridges follow the stream past six small waterfalls. In October the beech trees turn orange and the water is loud.",
        "> Go on a weekday. On autumn Sundays half of Freiburg has the same idea.",
        "At the top, the hut at Hofgut Sternen serves a lentil soup I still think about. Take the train back from Hinterzarten.",
      ],
    },
    {
      title: "دره راونا در پاییز",
      slug: "دره-راونا-پاییز",
      summary: "مسیر حلقوی کوتاهی با آبشار، پل راه‌آهن و کلبه‌ای با سوپ خیلی خوب.",
      body: [
        "دره راونا پایین پل بزرگ راه‌آهن در هولن‌تال شروع می‌شود، نیم ساعت با قطار از فرایبورگ. مسیر حلقوی ۹ کیلومتر است با ۳۰۰ متر صعود: آسان، ولی بعد از باران خیس و لغزنده.",
        "پله‌ها و پل‌های چوبی کنار جوی آب از کنار شش آبشار کوچک می‌گذرند. مهرماه راش‌ها نارنجی می‌شوند و صدای آب بلند است.",
        "> وسط هفته بروید. یکشنبه‌های پاییز نیمی از فرایبورگ همین فکر را دارد.",
        "بالای دره، کلبه هوفگوت اشترنن سوپ عدسی دارد که هنوز به آن فکر می‌کنم. برگشت را از هینترتسارتن با قطار بیایید.",
      ],
    },
    {
      title: "Die Ravennaschlucht im Herbst",
      slug: "ravennaschlucht-im-herbst",
      summary:
        "Eine kurze Runde mit Wasserfällen, einem Eisenbahnviadukt und einer Hütte mit sehr guter Suppe.",
      body: [
        "Die Ravennaschlucht beginnt unter dem großen Eisenbahnviadukt im Höllental, 30 Minuten mit dem Zug von Freiburg. Die Runde ist 9 km lang und hat 300 m Aufstieg: leicht, aber nach Regen nass und rutschig.",
        "Holzstufen und Brücken folgen dem Bach an sechs kleinen Wasserfällen vorbei. Im Oktober färben sich die Buchen orange, und das Wasser ist laut.",
        "> Geh unter der Woche. An Herbstsonntagen hat halb Freiburg dieselbe Idee.",
        "Oben gibt es in der Hütte am Hofgut Sternen eine Linsensuppe, an die ich heute noch denke. Zurück nimmst du den Zug ab Hinterzarten.",
      ],
    },
  ),
  story(
    "poetry",
    { category: "books", tags: ["poetry"], daysAgo: 64, cover: PHOTOS.books },
    {
      title: "Reading poetry on the trail",
      slug: "reading-poetry-on-the-trail",
      summary: "Why one poem per rest is the right amount.",
      body: [
        "On every long walk I carry a worn copy of Hesht Ketab by Sohrab Sepehri. At each rest I read one poem. Never two.",
        "One poem fits a rest: ten minutes, a sip of water, an apple. Two poems and the legs get cold and the head gets full.",
        "> A poem read on a mountain is a different poem.",
        "In German I carry Rilke, in English Mary Oliver. But it always comes back to Sepehri, because his poems are about walking, water and looking closely.",
      ],
    },
    {
      title: "شعر خواندن در راه",
      slug: "شعر-خواندن-در-راه",
      summary: "چرا یک شعر در هر استراحت اندازه درستی است.",
      body: [
        "در هر پیاده‌روی طولانی یک نسخه کهنه از هشت کتاب سهراب سپهری همراهم است. در هر استراحت یک شعر می‌خوانم. هرگز دو تا.",
        "یک شعر اندازه یک استراحت است: ده دقیقه، یک جرعه آب، یک سیب. دو شعر و پاها سرد می‌شوند و سر پر.",
        "> شعری که روی کوه خوانده شود، شعر دیگری است.",
        "به آلمانی ریلکه می‌برم و به انگلیسی مری الیور. ولی همیشه به سپهری برمی‌گردم، چون شعرهایش درباره راه رفتن، آب و دقیق نگاه کردن است.",
      ],
    },
    {
      title: "Gedichte lesen unterwegs",
      slug: "gedichte-lesen-unterwegs",
      summary: "Warum ein Gedicht pro Rast genau richtig ist.",
      body: [
        "Auf jeder langen Wanderung habe ich ein zerlesenes Exemplar von Hesht Ketab von Sohrab Sepehri dabei. Bei jeder Rast lese ich ein Gedicht. Nie zwei.",
        "Ein Gedicht passt in eine Rast: zehn Minuten, ein Schluck Wasser, ein Apfel. Bei zwei Gedichten werden die Beine kalt und der Kopf voll.",
        "> Ein Gedicht, das du auf einem Berg liest, ist ein anderes Gedicht.",
        "Auf Deutsch nehme ich Rilke mit, auf Englisch Mary Oliver. Aber am Ende lande ich immer wieder bei Sepehri, denn seine Gedichte handeln vom Gehen, vom Wasser und vom genauen Hinsehen.",
      ],
    },
  ),
  story(
    "boots",
    { category: "gear", tags: ["lists"], daysAgo: 78, cover: PHOTOS.desk },
    {
      title: "Boots I have loved and lost",
      slug: "boots-loved-and-lost",
      summary: "Ten years, six pairs, one honest ranking.",
      body: [
        "Six pairs of boots in ten years. Two were great, two were fine and two gave me blisters I still remember.",
        "## What I learned",
        "* Buy in the afternoon, when your feet are bigger | Walk down a ramp in the shop: your toes must not touch | Good boots can be resoled; mine have been twice | Light trail shoes are enough for most German paths",
        "My current pair is from 2021. They have walked the Rheinsteig, the Malerweg and the Lake Constance path. They are ugly now, and I love them.",
      ],
    },
    {
      title: "کفش‌هایی که دوست داشتم و از دست دادم",
      slug: "کفش-هایی-که-دوست-داشتم",
      summary: "ده سال، شش جفت، یک رتبه‌بندی صادقانه.",
      body: [
        "شش جفت کفش در ده سال. دو تا عالی بودند، دو تا معمولی و دو تا تاول‌هایی دادند که هنوز یادم است.",
        "## چه یاد گرفتم",
        "* بعدازظهر بخرید، وقتی پاها بزرگ‌ترند | در مغازه از سراشیبی پایین بروید: انگشت‌ها نباید به جلو بخورند | کفش خوب را می‌شود کف‌زد؛ کفش من دو بار | برای بیشتر راه‌های آلمان کفش سبک پیاده‌روی کافی است",
        "جفت فعلی‌ام مال ۱۴۰۰ است. راینشتایگ، مالرویگ و مسیر دریاچه کنستانس را رفته‌اند. حالا زشت‌اند و دوستشان دارم.",
      ],
    },
    {
      title: "Wanderschuhe, geliebt und verloren",
      slug: "wanderschuhe-geliebt-und-verloren",
      summary: "Zehn Jahre, sechs Paar, eine ehrliche Rangliste.",
      body: [
        "Sechs Paar Wanderschuhe in zehn Jahren. Zwei waren großartig, zwei in Ordnung, und zwei haben mir Blasen beschert, an die ich mich noch heute erinnere.",
        "## Was ich gelernt habe",
        "* Kauf am Nachmittag, wenn deine Füße größer sind | Geh im Laden eine Rampe hinunter: Die Zehen dürfen nicht anstoßen | Gute Schuhe lassen sich neu besohlen; meine wurden es schon zweimal | Für die meisten Wege in Deutschland reichen leichte Wanderschuhe",
        "Mein jetziges Paar ist von 2021. Es ist den Rheinsteig, den Malerweg und den Bodensee-Rundweg gegangen. Es ist inzwischen hässlich, und ich liebe es.",
      ],
    },
  ),
  story(
    "brocken",
    { category: "walks", tags: [], daysAgo: 92, cover: PHOTOS.hiker },
    {
      title: "Up the Brocken the long way",
      slug: "brocken-the-long-way",
      summary:
        "21 km and 880 m of climb through the old forest of the Harz, while the steam train takes the easy way.",
      body: [
        "Most people reach the Brocken (1,141 m) by the narrow-gauge steam train from Wernigerode. We walked from Bad Harzburg, through the Eckertal and up the Goethe path.",
        "The forest here is changing: many spruce trees are dead, grey and standing, and young birches grow between them. It looks sad at first, then hopeful.",
        "> Goethe climbed it in December 1777. We did it in August and still needed jackets at the top.",
        "* 21 km | 880 m of climb | 7 hours | Back down by the steam train, which is worth it once",
      ],
    },
    {
      title: "از راه طولانی تا قله بروکن",
      slug: "راه-طولانی-بروکن",
      summary: "۲۱ کیلومتر و ۸۸۰ متر صعود از میان جنگل کهن هارتس، وقتی قطار بخار از راه آسان می‌رود.",
      body: [
        "بیشتر آدم‌ها با قطار بخار باریک از ورنیگرود به بروکن (۱۱۴۱ متر) می‌رسند. ما از باد هارتسبورگ، از دره اکرتال و راه گوته پیاده رفتیم.",
        "جنگل این‌جا در حال تغییر است: بسیاری از صنوبرها خشک و خاکستری ایستاده‌اند و میانشان توس‌های جوان می‌رویند. اول غمگین به نظر می‌رسد، بعد امیدوار.",
        "> گوته آذر ۱۱۵۶ از آن بالا رفت. ما مرداد رفتیم و باز بالای قله بارانی لازم شد.",
        "* ۲۱ کیلومتر | ۸۸۰ متر صعود | ۷ ساعت | برگشت با قطار بخار، که یک بار ارزشش را دارد",
      ],
    },
    {
      title: "Auf dem langen Weg zum Brocken",
      slug: "auf-dem-langen-weg-zum-brocken",
      summary:
        "21 km und 880 m Aufstieg durch den alten Wald im Harz, während die Dampfbahn den bequemen Weg nimmt.",
      body: [
        "Die meisten kommen mit der schmalspurigen Dampfbahn ab Wernigerode auf den Brocken (1.141 m). Wir sind von Bad Harzburg aus gegangen, durch das Eckertal und den Goetheweg hinauf.",
        "Der Wald verändert sich hier: Viele Fichten sind tot, stehen grau da, und dazwischen wachsen junge Birken. Erst sieht es traurig aus, dann hoffnungsvoll.",
        "> Goethe stieg im Dezember 1777 hinauf. Wir waren im August da und brauchten oben trotzdem Jacken.",
        "* 21 km | 880 m Aufstieg | 7 Stunden | Zurück mit der Dampfbahn, einmal lohnt sich das",
      ],
    },
  ),
  story(
    "two-languages",
    { category: "books", tags: [], daysAgo: 106, cover: PHOTOS.books },
    {
      title: "Reading in two languages",
      slug: "reading-in-two-languages",
      summary: "Persian in the evening, English on the train, and German for work.",
      body: [
        "I read Persian for the heart and English for the curiosity. German is the language I work in, so I read it least for pleasure.",
        "Some books I read twice, once in each language. Hafez in Persian and then in Dick Davis’ English is like seeing a room by day and by candlelight.",
        "> Every translation is a walk on someone else’s path.",
        "My one rule: never read a translation into Persian of a book I could read in English. The Persian shelf is for Persian writers.",
      ],
    },
    {
      title: "خواندن به دو زبان",
      slug: "خواندن-به-دو-زبان",
      summary: "فارسی شب‌ها، انگلیسی در قطار، و آلمانی برای کار.",
      body: [
        "فارسی را برای دل می‌خوانم و انگلیسی را برای کنجکاوی. آلمانی زبان کار من است، پس کمتر از همه برای لذت می‌خوانمش.",
        "بعضی کتاب‌ها را دو بار می‌خوانم، هر بار به یک زبان. حافظ به فارسی و بعد به انگلیسیِ دیک دیویس، مثل دیدن یک اتاق در روز و در نور شمع است.",
        "> هر ترجمه، راه رفتن در مسیر کس دیگری است.",
        "تنها قانونم: ترجمه فارسی کتابی را که می‌توانم به انگلیسی بخوانم نمی‌خوانم. قفسه فارسی مال نویسنده‌های فارسی است.",
      ],
    },
    {
      title: "Lesen in zwei Sprachen",
      slug: "lesen-in-zwei-sprachen",
      summary: "Persisch am Abend, Englisch im Zug und Deutsch für die Arbeit.",
      body: [
        "Persisch lese ich fürs Herz und Englisch aus Neugier. Deutsch ist die Sprache, in der ich arbeite, deshalb lese ich es am seltensten zum Vergnügen.",
        "Manche Bücher lese ich zweimal, einmal in jeder Sprache. Hafis auf Persisch und dann im Englisch von Dick Davis: Das ist, als sähe man ein Zimmer bei Tag und bei Kerzenlicht.",
        "> Jede Übersetzung ist eine Wanderung auf dem Weg eines anderen.",
        "Meine einzige Regel: Ich lese nie die persische Übersetzung eines Buches, das ich auf Englisch lesen könnte. Das persische Regal gehört den persischen Autorinnen und Autoren.",
      ],
    },
  ),
  story(
    "malerweg",
    { category: "walks", tags: ["multi-day"], daysAgo: 120, cover: PHOTOS.trail },
    {
      title: "Eight days on the Malerweg",
      slug: "eight-days-malerweg",
      summary:
        "Sandstone towers, ladders and the Elbe below: the hardest and most beautiful walk of my year.",
      body: [
        "The Malerweg, the painters’ way, loops 112 km through Saxon Switzerland near Dresden. Painters like Caspar David Friedrich came here for the rocks. I came for the ladders.",
        "Eight stages, 4,300 m of climb, many iron steps fixed in narrow gaps. It is not technical, but you need a head for heights on the Schrammsteine.",
        "> The Bastei bridge at seven in the morning, before the buses: worth every early alarm.",
        "* 112 km in 8 days | Start and end in Pirna or Liebethal | Book the guesthouses in Schmilka early | The ferry across the Elbe in Bad Schandau runs every half hour",
      ],
    },
    {
      title: "هشت روز در مالرویگ",
      slug: "هشت-روز-مالرویگ",
      summary: "برج‌های ماسه‌سنگی، نردبان‌ها و رود البه در پایین: سخت‌ترین و زیباترین پیاده‌روی امسالم.",
      body: [
        "مالرویگ، «راه نقاشان»، ۱۱۲ کیلومتر در سوئیس ساکسونی نزدیک درسدن می‌چرخد. نقاشانی مثل کاسپار داوید فریدریش برای صخره‌ها به این‌جا آمدند. من برای نردبان‌ها آمدم.",
        "هشت مرحله، ۴۳۰۰ متر صعود و پله‌های آهنی بسیار در شکاف‌های باریک. فنی نیست، ولی روی شرام‌اشتاینه نباید از ارتفاع بترسید.",
        "> پل باستای ساعت هفت صبح، پیش از اتوبوس‌ها: ارزش هر بیدار شدن زودی را دارد.",
        "* ۱۱۲ کیلومتر در ۸ روز | شروع و پایان در پیرنا یا لیبه‌تال | مهمان‌خانه‌های اشمیلکا را زود رزرو کنید | قایق عبور از البه در باد شانداو هر نیم ساعت می‌رود",
      ],
    },
    {
      title: "Acht Tage auf dem Malerweg",
      slug: "acht-tage-auf-dem-malerweg",
      summary:
        "Sandsteintürme, Leitern und unten die Elbe: die schwerste und schönste Wanderung meines Jahres.",
      body: [
        "Der Malerweg führt in einer 112 km langen Runde durch die Sächsische Schweiz bei Dresden. Maler wie Caspar David Friedrich kamen wegen der Felsen her. Ich kam wegen der Leitern.",
        "Acht Etappen, 4.300 m Aufstieg, viele Eisenstufen in engen Spalten. Technisch ist das nicht, aber auf den Schrammsteinen solltest du schwindelfrei sein.",
        "> Die Basteibrücke um sieben Uhr morgens, vor den Bussen: jeden frühen Wecker wert.",
        "* 112 km in 8 Tagen | Start und Ziel in Pirna oder Liebethal | Buch die Pensionen in Schmilka früh | Die Elbfähre in Bad Schandau fährt jede halbe Stunde",
      ],
    },
  ),
];
