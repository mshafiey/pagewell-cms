import type { SamplePage } from "@pagewell/core/sandbox";
import { AI, card, tools } from "./company.pages.features.js";

// The German blocks of Orbita's Features page.

export const FEATURES_DE: SamplePage["t"]["de"]["blocks"] = [
  {
    type: "proposal",
    data: {
      kicker: "funktionen",
      heading: "Alles, was Ihre KI zum Helfen braucht. Nichts, was sie kaputt machen kann.",
      lede: "Orbita gibt Ihrer eigenen KI ein klares Menü: was Ihre Website kann, was Ihr Unternehmen ausmacht und wie Sie sprechen. Die KI bereitet die Arbeit vor, und Sie entscheiden, was online geht.",
      cta: { label: "Kostenlos starten", href: "/de/kontakt/" },
      cta2: { label: "Mit uns sprechen", href: "/de/kontakt/" },
      note: "läuft auf Ihrem eigenen Cloudflare · kostenloser Tarif",
      agent: "Claude · Vorschlag #128",
      intro: "„Die Frühlingskarte ist da. Das habe ich für Sie zur Prüfung vorbereitet:“",
      items: [
        {
          title: "Neuer Beitrag: „Unsere Frühlingskarte ist da“",
          meta: "Blog · 420 Wörter · Markenstimme: herzlich",
        },
        { title: "Seite aktualisieren: Speisekarte", meta: "Seite · 6 Blöcke geändert" },
        { title: "Neues Startseiten-Banner + 3 Fotos", meta: "Designvorschlag · Fotos per Einmal-Link" },
      ],
      approve: "Alle freigeben",
      reject: "Ablehnen",
      log: "↳ jeder Schritt steht im Aktivitätsprotokoll",
    },
  },
  { type: "logos", data: { label: "funktioniert mit der KI, die Sie schon nutzen", items: AI } },
  {
    type: "connect",
    data: {
      heading: "Claude, ChatGPT oder Gemini in einer Minute verbinden",
      body: "Kopieren Sie den Link Ihrer Website in Ihre KI-App. Sie bittet Sie, sich anzumelden, und sieht dann nur die Werkzeuge, die Ihre Rolle erlaubt. Kein neues Konto, keine zusätzliche KI-Rechnung von uns.",
      tags: "Claude\nChatGPT\nGemini\nMCP",
      step1: "1 · Link Ihrer Website kopieren",
      url: "https://harbour-cafe.example/mcp",
      step2: "2 · das sieht Ihre KI jetzt",
      toolsTitle: "harbour-cafe.example · Rolle: Inhaber · Apps: Shop, Events",
      items: tools([
        "einen Beitrag schreiben",
        "eine Seite aus Blöcken bauen",
        "Einmal-Link für Fotos",
        "ein Design vorschlagen",
        "aus der Shop-App",
      ]),
    },
  },
  {
    type: "services",
    data: {
      heading: "Von der kurzen Nachricht zum fertigen Entwurf",
      items: [
        card(
          "Unternehmensprofil",
          "Wer Sie sind, was Sie verkaufen, Ihre Öffnungszeiten und Preise. Einmal geschrieben, in jedem Entwurf genutzt.",
        ),
        card(
          "Markenstimme",
          "Herzlich oder förmlich, kurz oder ausführlich, Wörter, die Sie lieben, und Wörter, die Sie nie verwenden.",
        ),
        card("Beiträge und Seiten", "Blogbeiträge in beiden Sprachen und Seiten aus Ihren eigenen Blöcken."),
        card(
          "Fotos, aber sicher",
          "Die KI fordert einen Einmal-Link zum Hochladen an. Fotos werden zuerst geprüft und verkleinert.",
        ),
        card(
          "Designvorschläge",
          "Eine neue Startseite oder ein Look zur Saison, direkt neben der heutigen Website gezeigt.",
        ),
        card(
          "Aktivitätsprotokoll",
          "Jeder Entwurf, jeder Upload und jede Entscheidung, mit Zeitpunkt und Auftraggeber.",
        ),
      ],
    },
  },
  {
    type: "rules",
    data: {
      heading: "Klare Grenzen, fest in die Plattform eingebaut",
      canTitle: "Ihre KI kann",
      can: "Beiträge und Seiten als Entwurf schreiben\nSeiten aus Ihren Blöcken bauen\nFotos per Einmal-Link hochladen\nEin neues Design vorschlagen\nIhr Profil, Ihre Markenstimme und Ihre Seiten lesen",
      neverTitle: "Ihre KI kann niemals",
      never:
        "Etwas veröffentlichen\nInhalte löschen\nEinstellungen, Benutzer oder Zahlungen ändern\nDie Website anderer Kunden sehen\nMehr tun, als Ihre Rolle erlaubt",
    },
  },
  {
    type: "roles",
    data: {
      heading: "Jede Person bekommt ihr eigenes Menü",
      intro:
        "Die KI handelt als die Person, die sie verbunden hat. Die KI eines Autors kann Beiträge schreiben. Nur die KI eines Inhabers kann ein neues Design vorschlagen.",
      items: [
        { name: "Inhaber", tools: "Beiträge\nSeiten\nFotos\nDesignvorschläge\nShop-Entwürfe" },
        { name: "Redakteur", tools: "Beiträge\nSeiten\nFotos\nShop-Entwürfe" },
        { name: "Autor", tools: "Beiträge\nFotos" },
      ],
    },
  },
  {
    type: "apps",
    data: {
      heading: "App einschalten, und Ihre KI lernt sie",
      items: [
        {
          icon: "shop",
          title: "Shop",
          body: "Produkte, Preise und Bestand.",
          meta: "+3 Werkzeuge",
          status: "ready",
        },
        {
          icon: "work",
          title: "Buchung",
          body: "Tische, Zimmer oder Termine.",
          meta: "+2 Werkzeuge",
          status: "ready",
        },
        {
          icon: "news",
          title: "Newsletter",
          body: "Die monatliche E-Mail als Entwurf schreiben.",
          meta: "+2 Werkzeuge",
          status: "ready",
        },
        {
          icon: "music",
          title: "Events",
          body: "Termine, Tickets und Erinnerungen.",
          meta: "+2 Werkzeuge",
          status: "ready",
        },
        {
          icon: "form",
          title: "Formulare",
          body: "Neue Nachrichten lesen und sortieren.",
          meta: "+1 Werkzeug",
          status: "ready",
        },
        {
          icon: "chat",
          title: "Telegram",
          body: "Mit Ihrer KI über Telegram sprechen.",
          meta: "demnächst",
          status: "soon",
        },
      ],
    },
  },
  {
    type: "band",
    data: {
      heading: "Unter der Haube",
      items: [
        card(
          "Ihr eigenes Cloudflare",
          "Läuft auf Ihrem Konto, im kostenlosen Tarif. Ihre Daten liegen nie auf unseren Servern.",
        ),
        card(
          "Eine Website pro Kunde",
          "Kunden teilen sich nichts miteinander: weder Daten noch den KI-Zugang.",
        ),
        card("Überall schnell", "Seiten entstehen am Netzwerkrand, nah bei Ihren Besuchern."),
        card("Zwei Sprachen", "Englisch und Persisch mit echtem Layout von rechts nach links."),
      ],
    },
  },
  {
    type: "cta",
    data: {
      heading: "Bereit, Ihrer KI eine echte Aufgabe zu geben?",
      body: "Starten Sie kostenlos auf Ihrem eigenen Cloudflare-Konto, oder lassen Sie uns alles einrichten.",
      link: { label: "Preise ansehen", href: "/de/preise/" },
    },
  },
];
