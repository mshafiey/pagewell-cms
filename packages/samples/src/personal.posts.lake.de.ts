import { box, bullets, checks, details, docOf, h2, p, pair, quote } from "./parts.js";

// The Lake Constance note in German. The post itself and its English text: personal.posts.lake.ts.

export const LAKE_DE = docOf(
  p(
    "Obstwiesen, Fähren und zu viel Kuchen. Drei leichte Tage am deutschen Ufer des Bodensees, mit Nächten in kleinen Pensionen: eine sanfte erste Mehrtagestour, und so gern war ich noch nie so langsam unterwegs.",
  ),
  box(
    "facts",
    "Die Tour in Kürze",
    "Strecke: 62 km in drei Tagen",
    "Aufstieg: insgesamt 360 m, das meiste davon am ersten Tag",
    "Niveau: leicht, breite Wege, ausgeschildert als „Bodensee-Rundweg“",
    "Start und Ziel: Überlingen und Kressbronn, beide mit Bahnhof",
    "Beste Zeit: Mai bis Oktober; September für Äpfel und ruhige Wege",
    "Schlafen: Pensionen, etwa 75–95 € pro Nacht für eine Person mit Frühstück",
  ),
  h2("Warum diese Tour"),
  p(
    "Ich hatte mir für dieses Jahr eine „richtige“ Wanderung versprochen: Berge, Hütten, schwerer Rucksack. Dann sagte mein Knie Nein. Also schlug Mahsa, eine Freundin von mir, das Gegenteil vor: drei leichte Tage am Nordufer des Sees, mit einer Pause für jedes Stück Kuchen.",
  ),
  p(
    "Es wurde eine der schönsten Wanderungen, die ich je gemacht habe. Nicht weil sie schwer war, sondern weil sie Platz ließ: zum Schauen, zum Reden, zum Lesen auf einer Bank, einen Meter vom Wasser entfernt.",
  ),
  h2("Die drei Etappen"),
  details(
    "Tag 1 · Überlingen → Meersburg · 22 km · 5 Std. · leicht",
    "Von der Uferpromenade in Überlingen steigt der Weg in die Weinberge über dem See. Das ist der einzige echte Anstieg der Tour, etwa 250 m, und der höchste Punkt (520 m) hat die weiteste Aussicht: der ganze See und an klaren Tagen der Säntis in der Schweiz.",
    "Mach den kurzen Abstecher zur Wallfahrtskirche Birnau, innen ganz in Rosa und Gold. Dann geht es hinunter nach Unteruhldingen, wo die Pfahlbauten im Wasser stehen, und weiter durch Obstwiesen nach Meersburg mit seiner alten Burg über dem Hafen.",
  ),
  details(
    "Tag 2 · Meersburg → Friedrichshafen · 19 km · 4,5 Std. · leicht",
    "Den ganzen Tag flach und grün. Der Weg führt zwischen Apfelbäumen und Ufer durch Hagnau und Immenstaad. An einem Stand mit Vertrauenskasse kauften wir Äpfel (ein Euro in die Dose) und aßen sie am Kiesstrand von Hagnau.",
    "Friedrichshafen ist größer und lauter, aber das Zeppelin Museum am Hafen ist eine Stunde wert, und die lange Promenade ist perfekt zum Sonnenuntergang.",
  ),
  details(
    "Tag 3 · Friedrichshafen → Kressbronn · 21 km · 5 Std. · leicht",
    "Aus der Stadt hinaus geht es durch das Eriskircher Ried, ein stilles Naturschutzgebiet mit Schilf und alten Bäumen, wo die Schussen in den See fließt. Im Frühling sind die Wiesen blau von Iris, im September gibt es Reiher und Stille.",
    "Mittagessen in Langenargen, unterhalb des kleinen maurischen Schlosses Montfort, dann die letzten Kilometer nach Kressbronn und zum Bahnhof.",
  ),
  quote("„Langsam ist auch eine Richtung.“ — geschrieben am zweiten Tag, auf einer Bank in Hagnau"),
  h2("Was ich gesehen habe"),
  bullets(
    "die Alpen über dem Wasser am ersten Morgen, dann zwei Tage lang nicht mehr",
    "einen Reiher beim Fischen an der Mündung der Schussen, zehn Meter neben dem Weg",
    "überall Apfelernte: Traktoren, Kisten und der Duft von Most",
    "sieben Stück Kuchen, der beste war der Pflaumenkuchen in Immenstaad",
  ),
  h2("Was ich eingepackt habe"),
  p("Für drei Tage mit Pensionen wog mein Rucksack sechseinhalb Kilo. Hak beim Packen einfach ab:"),
  checks(
    "Regenjacke: Der See macht sein eigenes Wetter",
    "Bequeme Wanderschuhe (schwere Stiefel brauchst du nicht)",
    "1 Liter Wasser und ein kleiner Beutel Proviant",
    "Sonnenhut und Sonnencreme: Zwischen den Obstwiesen gibt es wenig Schatten",
    "Badesachen für den Strand in Hagnau",
    "Bargeld für Vertrauenskassen und Hofstände",
    "Zwei Bücher und ein Notizbuch",
  ),
  h2("Passt die Tour zu dir?"),
  pair(
    box(
      "good",
      "Geh los, wenn",
      "du eine erste Mehrtagestour suchst, gern oft anhältst oder deine Knie ein Jahr Pause brauchen.",
    ),
    box(
      "bad",
      "Lass es, wenn",
      "du Berge und Einsamkeit suchst: Im Juli und August sind auf dem Uferweg viele Fahrräder unterwegs.",
    ),
  ),
  h2("Praktische Tipps"),
  bullets(
    "Buch Pensionen für Sommerwochenenden früh; im September reichten zwei Wochen vorher.",
    "Jede Etappe endet an einem Bahnhof oder einer Bushaltestelle, du kannst also jeden Tag aufhören.",
    "Frag in deiner Pension nach der Echt Bodensee Card: Damit sind Busse und Bahnen rund um den See kostenlos.",
    "Lass einen Nachmittag ganz ohne Plan.",
  ),
  h2("Bücher, die ich dabeihatte"),
  bullets(
    "Der lebende Berg von Nan Shepherd, für die stillen Morgen",
    "Hesht Ketab von Sohrab Sepehri, ein Gedicht bei jeder Rast",
  ),
  p(
    "Am letzten Morgen nahmen wir das Schiff über den See, statt die letzten Kilometer noch einmal zu gehen. Auf diesem Weg verteilt niemand Medaillen, und genau darum geht es.",
  ),
);
