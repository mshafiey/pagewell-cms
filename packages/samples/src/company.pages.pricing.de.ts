import type { SamplePage } from "@pagewell/core/sandbox";
import { LISTS } from "./company.lists.js";
import { row } from "./company.pages.parts.js";

// The German blocks of Orbita's Pricing page.

export const PRICING_DE: SamplePage["t"]["de"]["blocks"] = [
  {
    type: "hero",
    data: {
      heading: "Ihre Website, Ihre KI, Ihr Cloudflare. Einfache Preise.",
      subheading:
        "Auf Ihrem eigenen Cloudflare-Konto ist die Plattform kostenlos. Sie bezahlen uns nur, wenn wir sie für Sie einrichten und betreuen sollen.",
    },
  },
  {
    type: "plans",
    data: {
      monthly: "Monatlich",
      yearly: "Jährlich · 2 Monate gratis",
      note: "Ihr KI-Abo (Claude, ChatGPT oder Gemini) gehört Ihnen. Wir verkaufen keine KI weiter und schlagen nichts auf.",
      items: [
        {
          name: "Selbst gehostet",
          for: "Für alle, die es gern selbst machen",
          price: "0 €",
          per: "für immer",
          note: "kostenloses Cloudflare-Konto nötig",
          features:
            "Alle Kernfunktionen\nKI-Entwürfe und -Vorschläge\n2 Sprachen, unbegrenzt viele Seiten\nHilfe aus der Community",
          link: { label: "Kostenlos installieren", href: "/de/kontakt/" },
        },
        {
          name: "Für Sie eingerichtet",
          for: "Für Unternehmen, die es fertig haben möchten",
          price: "29 €",
          yearPrice: "24 €",
          per: "/ Monat",
          note: "im Jahrestarif einmal jährlich 290 €",
          best: true,
          features:
            "Alles aus „Selbst gehostet“\nWir installieren es auf Ihrem Cloudflare\nUpdates und tägliche Backups\nKI verbunden und Profil gemeinsam geschrieben\nHilfe per E-Mail innerhalb von 1 Werktag",
          link: { label: "14 Tage testen", href: "/de/kontakt/" },
        },
        {
          name: "Agentur",
          for: "Für alle, die Websites für Kunden bauen",
          price: "99 €",
          yearPrice: "83 €",
          per: "/ Monat",
          note: "im Jahrestarif einmal jährlich 990 €",
          features:
            "Bis zu 15 Kunden-Websites\nEin Dashboard für alle Websites\nIhr eigenes Logo im Adminbereich\nBevorzugte Hilfe und ein gemeinsamer Chat",
          link: { label: "Mit uns sprechen", href: "/de/kontakt/" },
        },
      ],
    },
  },
  {
    type: "compare",
    data: {
      heading: "Was in jedem Tarif steckt",
      columns: "Selbst gehostet | Für Sie eingerichtet | Agentur",
      items: [
        row("Beiträge, Seiten und Fotos", "✓", "✓", "✓"),
        row("Eigene KI verbinden", "✓", "✓", "✓"),
        row("Unternehmensprofil und Markenstimme", "✓", "✓", "✓"),
        row("Designvorschläge", "✓", "✓", "✓"),
        row("Apps (Shop, Buchung, Newsletter)", "✓", "✓", "✓"),
        row("Installation durch uns", "–", "✓", "✓"),
        row("Updates und Backups", "Sie selbst", "✓", "✓"),
        row("Anzahl der Websites", "1", "1", "15"),
        row("Hilfe", "Community", "E-Mail", "bevorzugt"),
      ],
    },
  },
  {
    type: "costs",
    data: {
      heading: "Was ein kleines Unternehmen wirklich bezahlt",
      body: "Ein Beispiel: ein Café mit einer Website in zwei Sprachen, einem Shop und einem monatlichen Newsletter.",
      items: [
        { what: "Hosting bei Cloudflare", who: "kostenloser Tarif, keine Zahlung", price: "0 €" },
        { what: "Ihre Webadresse", who: "an Ihren Domain-Anbieter", price: "≈ 1 € / Monat" },
        { what: "Ihre KI", who: "nur, wenn Sie noch keine haben", price: "≈ 20 € / Monat" },
        { what: "Orbita, für Sie eingerichtet", who: "optional", price: "24–29 € / Monat" },
      ],
    },
  },
  { type: "list-questions", data: { listId: LISTS.pricingQuestions } },
  {
    type: "cta",
    data: {
      heading: "Nicht sicher, welcher Tarif passt?",
      body: "Buchen Sie ein Gespräch von 20 Minuten. Wir sehen uns Ihre Website an und sagen Ihnen ehrlich, was passt.",
      link: { label: "Gespräch buchen", href: "/de/kontakt/" },
    },
  },
];
