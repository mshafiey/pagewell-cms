import type { SamplePage } from "@pagewell/core/sandbox";
import { LISTS } from "./company.lists.js";
import { PHOTOS } from "./company.photos.js";

// The German blocks of Orbita's home page.

export const HOME_DE = [
  {
    type: "hero",
    data: {
      mediaId: PHOTOS.designer.ref,
      heading: "Ihre KI erledigt die Routine. Sie behalten das letzte Wort.",
      subheading:
        "Verbinden Sie Ihre eigene KI, also Claude, ChatGPT oder Gemini, mit Ihrer Website. Die KI lernt, was Ihre Website kann und wie Ihre Marke spricht, und bereitet Beiträge, Seiten und Designs als Entwürfe vor. Sie geben frei.",
      cta: { label: "Kostenlos starten", href: "/de/kontakt/" },
    },
  },
  { type: "list-numbers", data: { listId: LISTS.homeNumbers, hideTitle: true } },
  {
    type: "services",
    data: {
      heading: "Ein Assistent, der Ihr Unternehmen kennt",
      items: [
        {
          icon: "work",
          title: "Bringen Sie Ihre eigene KI mit",
          body: "Verbinden Sie Claude, ChatGPT oder Gemini in einem Schritt. Ihr KI-Konto, Ihre Wahl.",
        },
        {
          icon: "news",
          title: "Lernt Ihr Unternehmen und Ihren Ton",
          body: "Ein Unternehmensprofil und eine Markenstimme, damit jeder Entwurf nach Ihnen klingt.",
        },
        {
          icon: "health",
          title: "Nur Entwürfe. Sie geben frei.",
          body: "Die KI veröffentlicht und löscht nie und ändert keine Einstellungen. Sie sehen jeden Vorschlag und entscheiden.",
        },
        {
          icon: "leaf",
          title: "Apps bringen ihr Neues bei",
          body: "Schalten Sie eine App für Shop, Buchung oder Newsletter ein, und Ihre KI lernt deren Werkzeuge, soweit Ihre Rolle es erlaubt.",
        },
      ],
    },
  },
  { type: "list-steps", data: { listId: LISTS.howItWorks } },
  {
    type: "photo-quote",
    data: {
      mediaId: PHOTOS.teamwork.ref,
      quote:
        "Ich sage Claude, was sich im Laden geändert hat. Zehn Minuten später warten der Beitrag, die Speisekarte und ein neues Banner auf mich. Ich klicke nur noch auf Freigeben.",
      author: "Lena Fischer",
      role: "Inhaberin, Hafencafé",
    },
  },
  { type: "latest-posts", data: { heading: "Aus dem Blog", count: 3 } },
  {
    type: "cta",
    data: {
      heading: "Sehen Sie, was Ihre KI vorbereiten würde",
      body: "Schicken Sie uns Ihre aktuelle Website. Wir bauen eine kostenlose Demo und zeigen die ersten drei Entwürfe, die Ihre KI vorschlagen würde.",
      link: { label: "Meine Demo erstellen", href: "/de/kontakt/" },
    },
  },
  {
    type: "contact",
    data: {
      heading: "Sprechen Sie mit einem Menschen",
      intro:
        "Jede Nachricht wird von jemandem aus unserem Team gelesen und beantwortet, meist innerhalb eines Werktags.",
      address: "Beispielstraße 12, 10115 Berlin",
      phone: "+49 30 555 0199",
      email: "hello@orbita.example",
      showMap: false,
    },
  },
] satisfies SamplePage["t"]["de"]["blocks"];
