import type { SampleBlock } from "../modules/sandbox/sample.js";

// Examples for the AI's "pages" guide (guide.build.ts): blocks as a personal site uses them.
// Made-up content, short on purpose; `guide.test.ts` checks each one against its schema.

export const PERSONAL_EXAMPLES = {
  hero: {
    type: "hero",
    data: {
      mediaId: "0000000000PH00000000000001",
      heading: "Long walks and good books.",
      subheading:
        "Hello, I’m Sam. I walk, I read, I write it down: routes through Germany, small stories from the trail and the books I carried.",
      cta: { label: "Read the notes", href: "/en/category/walks/" },
    },
  },
  now: {
    type: "now",
    data: {
      heading: "Right now",
      items: [
        {
          label: "Walking next",
          title: "Westweg, stage 4",
          meta: "Saturday · Forbach to Alexanderschanze · 21 km",
          link: { label: "See the walks", href: "/en/walks/" },
        },
        {
          label: "Reading now",
          title: "Braiding Sweetgrass, Robin Wall Kimmerer",
          meta: "page 240 of 390",
          progress: 62,
          link: { label: "See the shelf", href: "/en/books/" },
        },
      ],
    },
  },
  "latest-posts": { type: "latest-posts", data: { heading: "Latest notes", count: 4 } },
  walk: {
    type: "walk",
    data: {
      kicker: "Walk of the month",
      heading: "Three days on the Lake Constance path",
      body: "Flat, gentle and full of orchards. Good for a first multi-day walk, with a train station or a bus stop at the end of every stage.",
      mediaId: "0000000000PH00000000000002",
      km: 62,
      climb: 360,
      time: "3 days",
      heights: "400, 430, 480, 520, 470, 420, 400, 405, 398, 402, 396, 400",
      profile: "Height profile · highest point 520 m",
      link: { label: "See the route and notes", href: "/en/three-days-lake-constance/" },
    },
  },
  books: {
    type: "books",
    data: {
      heading: "What I read on the way",
      items: [
        {
          title: "The Living Mountain",
          author: "Nan Shepherd",
          shelf: "Read",
          lang: "EN",
          year: "1977",
          stars: 5,
        },
        { title: "Hesht Ketab", author: "Sohrab Sepehri", shelf: "Read", lang: "FA", year: "1976", stars: 5 },
      ],
    },
  },
  newsletter: {
    type: "newsletter",
    data: {
      heading: "The Sunday letter",
      body: "Every other Sunday: one new note, one book, one photo I liked. No ads, ever. 1,840 readers.",
      button: "Send it to me",
    },
  },
  walks: {
    type: "walks",
    data: {
      heading: "Six walks in Germany",
      map: true,
      items: [
        {
          name: "Lake Constance path",
          region: "Lake Constance",
          level: "easy",
          km: 62,
          climb: 360,
          time: "3 days",
          text: "Orchards, ferries and cake. A perfect first multi-day walk.",
          x: 40,
          y: 84,
        },
        {
          name: "Westweg, north part",
          region: "Black Forest",
          level: "medium",
          km: 98,
          climb: 2900,
          time: "5 days",
          text: "Dark forest, high moors and towers with long views.",
          x: 24,
          y: 80,
        },
      ],
    },
  },
  packing: {
    type: "packing",
    data: {
      heading: "Seven kilos, no more",
      body: "The list I use for three days with guesthouses. Tick things off as you pack; your ticks stay in this browser.",
      items: [
        { name: "Rain jacket", weight: "320 g" },
        { name: "Paper map and compass", weight: "120 g" },
      ],
    },
  },
  chart: {
    type: "chart",
    data: {
      heading: "Kilometres per month",
      intro: "The first half of this year, from my walking notes.",
      kind: "bar",
      series: "Kilometres",
      points: [
        { label: "Jan", values: [62] },
        { label: "Feb", values: [48] },
      ],
      source: "My own walking log",
    },
  },
  slider: {
    type: "slider",
    data: {
      fromPosts: false,
      featuredOnly: false,
      count: 2,
      heading: "On the trail",
      slides: [
        {
          mediaId: "0000000000PH00000000000001",
          title: "Above the valley",
          caption: "Day two, after the long climb",
        },
        {
          mediaId: "0000000000PH00000000000002",
          title: "Through the meadow",
          caption: "The quiet path below the peaks",
        },
      ],
    },
  },
  cta: {
    type: "cta",
    data: {
      heading: "Walk with me",
      body: "Twice a year I lead a small group walk for readers: eight people, one easy route and a picnic.",
      link: { label: "Join a group walk", href: "/en/contact/" },
    },
  },
  recommend: {
    type: "recommend",
    data: {
      kicker: "Your turn",
      mediaId: "0000000000PH00000000000003",
      heading: "Recommend me a book",
      intro:
        "Something with walking, mountains or long slow journeys. I read every suggestion and answer the good ones in the Sunday letter.",
      button: "Send suggestion",
    },
  },
  "text-image": {
    type: "text-image",
    data: {
      mediaId: "0000000000PH00000000000003",
      heading: "Walking is how I think. Writing is how I remember.",
      body: {
        type: "doc",
        content: [
          {
            type: "paragraph",
            content: [
              {
                type: "text",
                text: "I grew up in a small town by the sea, walking the coast path with my grandmother on Sundays. Today I live near the Black Forest, and I work three days a week in a library.",
              },
            ],
          },
          {
            type: "paragraph",
            content: [
              {
                type: "text",
                text: "The other days I walk, read and write. This site is my notebook: routes, small stories from the trail and the books I carried.",
              },
            ],
          },
        ],
      },
      imageSide: "end",
    },
  },
  cards: {
    type: "cards",
    data: {
      heading: "Why I write",
      cards: [
        {
          title: "To slow down",
          body: "A walk at four kilometres an hour shows you things a train never will.",
        },
        {
          title: "To share routes",
          body: "Honest notes, so you know if a walk is right for you before you go.",
        },
      ],
    },
  },
  "side-text": {
    type: "side-text",
    data: {
      heading: "What I use",
      body: {
        type: "doc",
        content: [
          {
            type: "bulletList",
            content: [
              {
                type: "listItem",
                content: [
                  {
                    type: "paragraph",
                    content: [{ type: "text", text: "Boots: the same pair since 2021, resoled twice" }],
                  },
                ],
              },
              {
                type: "listItem",
                content: [
                  {
                    type: "paragraph",
                    content: [{ type: "text", text: "Maps: paper first, an app as backup" }],
                  },
                ],
              },
            ],
          },
        ],
      },
    },
  },
  "notes-list": {
    type: "notes-list",
    data: {
      heading: "Notes, month by month",
      items: [
        {
          date: "2026-11-16",
          title: "What I pack for a three-day walk",
          text: "Seven kilos, one paper map, two books (one is always too many).",
          tags: "gear\nlists",
          link: { label: "Read", href: "/en/packing-three-day-walk/" },
        },
        {
          date: "2026-11-09",
          title: "Three days on the Lake Constance path",
          text: "Orchards, ferries and too much cake, stage by stage.",
          tags: "walks\nLake Constance",
          link: { label: "Read", href: "/en/three-days-lake-constance/" },
        },
      ],
    },
  },
  contact: {
    type: "contact",
    data: {
      heading: "Send a message",
      intro:
        "Tell me which route and when you are going, or where you like to walk. I read everything on Sunday mornings with a big cup of tea. Your email is only used to answer you.",
      email: "hello@example.com",
      showMap: false,
    },
  },
} satisfies Record<string, SampleBlock>;
