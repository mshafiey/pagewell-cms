import type { SamplePage } from "@pagewell/core/sandbox";
import { LISTS } from "./company.lists.js";
import { card } from "./company.pages.features.js";
import { film, job, mosaic } from "./company.pages.parts.js";
import { PHOTOS } from "./company.photos.js";
import { doc } from "./parts.js";

// The German blocks of Orbita's About page.

export const ABOUT_DE: SamplePage["t"]["de"]["blocks"] = [
  {
    type: "hero",
    data: {
      heading: "Wir bauen die Website-Plattform, die wir uns für die Läden unserer Eltern gewünscht haben.",
      subheading:
        "Orbita ist ein kleines Team in Berlin. Wir finden: KI soll die Routine beim Betrieb einer Website übernehmen, und Menschen sollen immer das letzte Wort haben.",
    },
  },
  { type: "mosaic", data: { heading: "Unser Büro", ...mosaic } },
  { type: "embed", data: { heading: "Ein Film, den wir mögen", ...film } },
  {
    type: "side-text",
    data: {
      heading: "Angefangen hat es mit einer Bäckerei",
      body: doc(
        "2023 bat uns unsere Freundin Hannah, auf der Website ihrer Bäckerei „nur kurz die Öffnungszeiten zu ändern“. Es brauchte einen Entwickler, zwei E-Mails und eine Woche.",
        "Zur gleichen Zeit ließ sie ihre Beiträge schon von ChatGPT schreiben. Schreiben konnte die KI. Sie hatte nur keinen sicheren Weg zu ihrer Website.",
        "Also haben wir einen gebaut: eine Website, die Ihrer eigenen KI genau sagt, was sie darf, alles als Entwurf aufbewahrt und auf Sie wartet. Hannah gibt die Beiträge der Woche heute am Sonntag frei, in fünf Minuten.",
      ),
    },
  },
  { type: "list-numbers", data: { listId: LISTS.aboutNumbers, hideTitle: true } },
  {
    type: "cards",
    data: {
      heading: "Drei Versprechen, die in jeder Funktion stecken",
      cards: [
        card(
          "Menschen entscheiden",
          "Die KI bereitet vor, ein Mensch gibt frei. Wir werden nie eine Funktion anbieten, mit der KI von selbst veröffentlicht.",
        ),
        card(
          "Ihre Daten bleiben Ihre",
          "Ihre Website läuft auf Ihrem eigenen Cloudflare-Konto. Ohne Ihre Einladung sehen wir sie nicht.",
        ),
        card(
          "Klein ist schön",
          "Zuerst der kostenlose Tarif, einfache Ansichten, klare Worte. Wenn unsere Eltern nicht damit zurechtkommen, ist es nicht fertig.",
        ),
      ],
    },
  },
  { type: "list-people", data: { listId: LISTS.team } },
  { type: "list-timeline", data: { listId: LISTS.story } },
  {
    type: "jobs",
    data: {
      heading: "Möchten Sie mit uns daran bauen?",
      intro: "Wir stellen mit Bedacht ein, gern auch remote in Europa. Persisch oder Deutsch ist ein Plus.",
      items: [
        job("Senior TypeScript Engineer (m/w/d)", "remote · EU · Vollzeit", "/de/kontakt/", "Bewerben"),
        job(
          "Kundenbetreuung auf Persisch (m/w/d)",
          "Berlin oder remote · Teilzeit",
          "/de/kontakt/",
          "Bewerben",
        ),
        job("Product Designer (m/w/d)", "Berlin · Vollzeit", "/de/kontakt/", "Bewerben"),
      ],
    },
  },
  {
    type: "text-image",
    data: {
      mediaId: PHOTOS.openSign.ref,
      heading: "Kommen Sie freitags vorbei",
      body: doc(
        "Beispielstraße 12, Berlin. Jeden Freitagnachmittag steht unsere Tür für einen Kaffee offen. Bringen Sie Ihren Laptop und Ihre Fragen mit.",
      ),
      imageSide: "end",
    },
  },
];
