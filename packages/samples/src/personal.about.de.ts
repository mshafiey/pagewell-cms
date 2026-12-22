import type { SamplePage } from "@pagewell/core/sandbox";
import { doc } from "./parts.js";
import { LISTS } from "./personal.lists.js";
import { PHOTOS } from "./personal.photos.js";

// Sam's About page in German. The page itself with the English and Persian blocks: personal.about.ts.

export const ABOUT_DE: SamplePage["t"]["de"]["blocks"] = [
  {
    type: "hero",
    data: {
      mediaId: PHOTOS.hiker.ref,
      heading: "Hallo, ich bin Sam.",
      subheading: "Wanderer, Leser und Bibliothekar in Teilzeit, zu Hause am Rand des Schwarzwalds.",
    },
  },
  {
    type: "text-image",
    data: {
      mediaId: PHOTOS.desk.ref,
      heading: "Beim Gehen denke ich nach. Beim Schreiben erinnere ich mich.",
      body: doc(
        "Ich bin in einer kleinen Stadt am Meer aufgewachsen und sonntags mit meiner Großmutter den Küstenweg gegangen. Heute lebe ich am Schwarzwald und arbeite drei Tage die Woche in einer Bibliothek.",
        "An den anderen Tagen wandere, lese und schreibe ich. Diese Seite ist mein Notizbuch: Routen, kleine Geschichten von unterwegs und die Bücher, die ich dabeihatte.",
        "* Am Schwarzwald | Bibliothekar, drei Tage die Woche | Wandert seit 2005 | Langsamer Leser",
      ),
      imageSide: "end",
    },
  },
  {
    type: "cards",
    data: {
      heading: "Warum ich schreibe",
      cards: [
        {
          title: "Um langsamer zu werden",
          body: "Mit vier Kilometern pro Stunde siehst du Dinge, die dir kein Zug je zeigt.",
        },
        {
          title: "Um Routen zu teilen",
          body: "Ehrliche Notizen, damit du vorher weißt, ob eine Wanderung zu dir passt.",
        },
        {
          title: "Um mehr zu lesen",
          body: "Wenn ich über Bücher schreibe, lese ich sie zu Ende, und ich lese sie besser.",
        },
      ],
    },
  },
  { type: "list-timeline", data: { listId: LISTS.myPath } },
  {
    type: "side-text",
    data: {
      heading: "Was ich benutze",
      body: doc(
        "* Schuhe: seit 2021 dasselbe Paar, zweimal neu besohlt | Karten: zuerst Papier, eine App als Reserve | Notizbuch: A6, kariert, immer Bleistift | Kamera: nur mein Handy | Diese Seite: Pagewell, und meine eigene KI schreibt die ersten Entwürfe der Routendaten. Den Rest schreibe ich.",
      ),
    },
  },
  {
    type: "side-text",
    data: {
      heading: "Anderswo",
      body: doc(
        "* „Langsame Kilometer“, Interview in einer Lokalzeitung, 2025 | „Bücher im Rucksack“, ein Wanderpodcast, Folge 48 | „Zehn Wanderungen im Schwarzwald“, Gastbeitrag in einem Wandermagazin",
      ),
    },
  },
  {
    type: "notes-list",
    data: {
      heading: "Notizen, Monat für Monat",
      items: [
        {
          date: "2026-11-16",
          title: "Was ich für drei Tage Wandern einpacke",
          text: "Sieben Kilo, eine Papierkarte, zwei Bücher (eins ist immer zu viel).",
          tags: "Ausrüstung\nListen",
          link: { label: "Lesen", href: "/de/packliste-drei-tage-wandern/" },
        },
        {
          date: "2026-11-09",
          title: "Drei Tage auf dem Bodensee-Rundweg",
          text: "Obstwiesen, Fähren und zu viel Kuchen, Etappe für Etappe.",
          tags: "Wandern\nBodensee",
          link: { label: "Lesen", href: "/de/drei-tage-am-bodensee/" },
        },
        {
          date: "2026-11-02",
          title: "Regen am Feldberg",
          text: "200 Meter vor dem Gipfel sind wir umgekehrt. Es war die beste Entscheidung des Jahres.",
          tags: "Wandern\nSchwarzwald",
          link: { label: "Lesen", href: "/de/regen-am-feldberg/" },
        },
        {
          date: "2026-10-19",
          title: "Fünf Bücher, die mir Lust aufs Wandern gemacht haben",
          text: "Von Nan Shepherd bis Sohrab Sepehri, mit einer Überraschung.",
          tags: "Bücher\nListen",
          link: { label: "Lesen", href: "/de/fuenf-buecher-zum-wandern/" },
        },
      ],
    },
  },
  {
    type: "cta",
    data: {
      heading: "Lass uns zusammen wandern",
      body: "Ich beantworte jeden Brief, in Ruhe. Und zweimal im Jahr führe ich eine kleine Gruppenwanderung für Leserinnen und Leser.",
      link: { label: "Schreib mir", href: "/de/kontakt/" },
    },
  },
];
