import type { SamplePost } from "@pagewell/core/sandbox";
import { box, bullets, checks, details, docOf, h2, p, pair, quote } from "./parts.js";
import { PHOTOS } from "./personal.photos.js";
import { LAKE_DE } from "./personal.posts.lake.de.js";
import { LAKE_FA } from "./personal.posts.lake.fa.js";

// Sam's Lake Constance note in full with the post parts: facts box,
// the three stages that open and close, a quote, a tick-off packing list and a "for you / not for you" pair.
// Persian: personal.posts.lake.fa.ts, German: personal.posts.lake.de.ts.

const LAKE_EN = docOf(
  p(
    "Orchards, ferries and too much cake. Three easy days along the German shore of Lake Constance (the Bodensee), sleeping in small guesthouses: a gentle first multi-day walk, and the slowest I have ever been happy to be.",
  ),
  box(
    "facts",
    "The walk in short",
    "Distance: 62 km in three days",
    "Climb: 360 m in total, most of it on day one",
    "Level: easy, wide paths, signposted “Bodensee-Rundweg”",
    "Start and end: Überlingen and Kressbronn, both with a train station",
    "Best time: May to October; September for apples and quiet paths",
    "Sleep: guesthouses, about €75–95 a night for one person with breakfast",
  ),
  h2("Why this walk"),
  p(
    "I had promised myself a “real” walk this year: mountains, huts, a heavy pack. Then my knee said no. So my friend Mahsa suggested the opposite: three easy days along the north shore of the lake, stopping for every slice of cake.",
  ),
  p(
    "It turned out to be one of the best walks I have done. Not because it was hard, but because it left space: to look, to talk, to read on a bench with the water a metre away.",
  ),
  h2("The three stages"),
  details(
    "Day 1 · Überlingen → Meersburg · 22 km · 5 h · easy",
    "From the lake promenade in Überlingen the path climbs into the vineyards above the shore. This is the only real climb of the walk, about 250 m, and the highest point (520 m) has the widest view: the whole lake, and on a clear day the Säntis in Switzerland.",
    "Take the short detour to the pilgrimage church of Birnau, pink and gold inside. Then down to Unteruhldingen, where the pile dwellings stand in the water, and on through orchards to Meersburg and its old castle above the harbour.",
  ),
  details(
    "Day 2 · Meersburg → Friedrichshafen · 19 km · 4.5 h · easy",
    "Flat and green all day. The path runs between apple trees and the shore, through Hagnau and Immenstaad. We bought apples from an honesty box (one euro in the tin) and ate them on the pebble beach at Hagnau.",
    "Friedrichshafen is bigger and louder, but the Zeppelin Museum by the harbour is worth an hour, and the long promenade is perfect at sunset.",
  ),
  details(
    "Day 3 · Friedrichshafen → Kressbronn · 21 km · 5 h · easy",
    "Out of town through the Eriskircher Ried, a quiet nature reserve of reeds and old trees where the Schussen river meets the lake. In spring the meadows are blue with irises; in September it is herons and silence.",
    "Lunch in Langenargen, below the little Moorish castle of Montfort, then the last kilometres to Kressbronn and its station.",
  ),
  quote("“Slow is also a direction.” — written on day two, on a bench in Hagnau"),
  h2("What I saw"),
  bullets(
    "the Alps across the water on the first morning, then not again for two days",
    "a heron fishing at the mouth of the Schussen, ten metres from the path",
    "apple harvest everywhere: tractors, crates and the smell of cider",
    "seven slices of cake, of which the plum cake in Immenstaad was the best",
  ),
  h2("What I packed"),
  p("For three days with guesthouses my pack weighed six and a half kilos. Tick things off as you pack:"),
  checks(
    "Rain jacket: the lake makes its own weather",
    "Comfortable trail shoes (no heavy boots needed)",
    "1 litre of water and a small snack bag",
    "Sun cap and sun cream: there is little shade between the orchards",
    "Swimming things for the beach at Hagnau",
    "Cash for honesty boxes and farm stalls",
    "Two books and a notebook",
  ),
  h2("Is it for you?"),
  pair(
    box(
      "good",
      "Go if",
      "you want a first multi-day walk, you like to stop often, or your knees need a rest year.",
    ),
    box(
      "bad",
      "Skip if",
      "you are looking for mountains and solitude: in July and August the shore path is busy with bikes.",
    ),
  ),
  h2("Practical tips"),
  bullets(
    "Book guesthouses early for summer weekends; in September two weeks ahead was enough.",
    "Every stage ends at a train station or a bus stop, so you can stop any day.",
    "Ask your guesthouse for the Echt Bodensee card: buses and trains around the lake are free with it.",
    "Leave one afternoon with no plan at all.",
  ),
  h2("Books I carried"),
  bullets(
    "The Living Mountain by Nan Shepherd, for the quiet mornings",
    "Hesht Ketab by Sohrab Sepehri, one poem at each rest",
  ),
  p(
    "On the last morning we took the boat across the lake instead of walking the final kilometres again. Nobody gives out medals on this path, and that is exactly the point.",
  ),
);

export const LAKE_POST: SamplePost = {
  key: "lake-constance",
  category: "walks",
  tags: ["lake-constance", "multi-day", "easy-walks"],
  daysAgo: 15,
  cover: PHOTOS.trail,
  t: {
    en: {
      title: "Three days on the Lake Constance path",
      slug: "three-days-lake-constance",
      summary:
        "Orchards, ferries and too much cake: 62 km in three easy days from Überlingen to Kressbronn, stage by stage, with what I packed and where to sleep.",
      body: LAKE_EN,
    },
    fa: {
      title: "سه روز در مسیر دریاچه کنستانس",
      slug: "سه-روز-دریاچه-کنستانس",
      summary:
        "باغ‌های میوه، کشتی‌ها و کیک زیادی: ۶۲ کیلومتر در سه روز آسان از اوبرلینگن تا کرسبرون، مرحله به مرحله، با فهرست وسایل و جای خواب.",
      body: LAKE_FA,
    },
    de: {
      title: "Drei Tage auf dem Bodensee-Rundweg",
      slug: "drei-tage-am-bodensee",
      summary:
        "Obstwiesen, Fähren und zu viel Kuchen: 62 km in drei leichten Tagen von Überlingen nach Kressbronn, Etappe für Etappe, mit Packliste und Schlafplätzen.",
      body: LAKE_DE,
    },
  },
};
