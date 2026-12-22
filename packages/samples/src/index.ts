// `@pagewell/samples`: the sample sites as plain data. Core's sandbox loads one into a site (ADR 0071).
import type { Sample, SampleSites } from "@pagewell/core/sandbox";
import { SAMPLE_BUSINESS } from "./business.js";
import { COMPANY_LISTS } from "./company.lists.js";
import { COMPANY_PAGES } from "./company.pages.js";
import { COMPANY_PHOTOS } from "./company.photos.js";
import { COMPANY_CATEGORIES, COMPANY_POSTS, COMPANY_TAGS } from "./company.posts.js";
import { COMPANY_MORE_POSTS } from "./company.posts.more.js";
import { BRAND_VOICE_POST, NO_PUBLISH_POST } from "./company.posts.parts.js";
import { CONNECT_POST, SHOP_APP_POST } from "./company.posts.parts.more.js";
import { PERSONAL_LISTS } from "./personal.lists.js";
import { PERSONAL_PAGES } from "./personal.pages.js";
import { PERSONAL_PHOTOS } from "./personal.photos.js";
import { PERSONAL_CATEGORIES, PERSONAL_POSTS, PERSONAL_TAGS } from "./personal.posts.js";
import { LAKE_POST } from "./personal.posts.lake.js";
import { PERSONAL_MORE_POSTS } from "./personal.posts.more.js";

const COMPANY: Sample = {
  preset: "company",
  business: SAMPLE_BUSINESS.company,
  brand: {
    look: { accent: "#4f46e5", base: "studio", font: "studio", size: "md", corners: "soft", kicker: "code" },
  },
  photos: COMPANY_PHOTOS,
  categories: COMPANY_CATEGORIES,
  tags: COMPANY_TAGS,
  // The posts name their writers (sample authors from the About page's team).
  authors: [
    { key: "mina", name: "Mina Rahimi" },
    { key: "tom", name: "Tom Weiss" },
    { key: "leila", name: "Leila Karimi" },
  ],
  posts: [
    { ...BRAND_VOICE_POST, author: "mina" },
    { ...NO_PUBLISH_POST, author: "tom" },
    { ...CONNECT_POST, author: "mina" },
    { ...SHOP_APP_POST, author: "leila" },
    ...COMPANY_POSTS.map((p, i) => ({ ...p, author: ["mina", "tom", "leila"][i % 3] })),
    ...COMPANY_MORE_POSTS.map((p, i) => ({ ...p, author: ["leila", "mina", "tom"][i % 3] })),
  ],
  pages: COMPANY_PAGES,
  lists: COMPANY_LISTS,
  // Labels match the Studio footer columns (Features · Pricing / About · Blog · Contact).
  menu: [
    { label: { en: "Features", fa: "امکانات", de: "Funktionen" }, to: { page: "features" } },
    { label: { en: "Pricing", fa: "قیمت", de: "Preise" }, to: { page: "pricing" } },
    { label: { en: "Blog", fa: "وبلاگ", de: "Blog" }, to: { category: "guides" } },
    { label: { en: "About", fa: "درباره ما", de: "Über uns" }, to: { page: "about" } },
    { label: { en: "Contact", fa: "تماس", de: "Kontakt" }, to: { page: "contact" } },
  ],
  footerMenu: [
    {
      label: { en: "Product", fa: "محصول", de: "Produkt" },
      to: { page: "features" },
      children: [
        { label: { en: "Features", fa: "امکانات", de: "Funktionen" }, to: { page: "features" } },
        { label: { en: "Pricing", fa: "قیمت", de: "Preise" }, to: { page: "pricing" } },
      ],
    },
    {
      label: { en: "Company", fa: "شرکت", de: "Unternehmen" },
      to: { page: "about" },
      children: [
        { label: { en: "About us", fa: "درباره ما", de: "Über uns" }, to: { page: "about" } },
        { label: { en: "Blog", fa: "وبلاگ", de: "Blog" }, to: { category: "guides" } },
        { label: { en: "Contact", fa: "تماس", de: "Kontakt" }, to: { page: "contact" } },
      ],
    },
  ],
};

const PERSONAL: Sample = {
  preset: "personal",
  business: SAMPLE_BUSINESS.personal,
  brand: {
    look: { accent: "#4d6b3c", base: "moss", font: "moss", size: "md", corners: "round", kicker: "line" },
  },
  photos: PERSONAL_PHOTOS,
  categories: PERSONAL_CATEGORIES,
  tags: PERSONAL_TAGS,
  posts: [LAKE_POST, ...PERSONAL_POSTS, ...PERSONAL_MORE_POSTS],
  pages: PERSONAL_PAGES,
  lists: PERSONAL_LISTS,
  menu: [
    { label: { en: "Notes", fa: "یادداشت‌ها", de: "Notizen" }, to: { category: "walks" } },
    { label: { en: "Walks", fa: "مسیرها", de: "Wanderungen" }, to: { page: "walks" } },
    { label: { en: "Books", fa: "کتاب‌ها", de: "Bücher" }, to: { page: "books" } },
    { label: { en: "About", fa: "درباره من", de: "Über mich" }, to: { page: "about" } },
    { label: { en: "Contact", fa: "تماس", de: "Kontakt" }, to: { page: "contact" } },
  ],
  footerMenu: [
    { label: { en: "Notes", fa: "یادداشت‌ها", de: "Notizen" }, to: { category: "walks" } },
    { label: { en: "Walks", fa: "مسیرها", de: "Wanderungen" }, to: { page: "walks" } },
    { label: { en: "Books", fa: "کتاب‌ها", de: "Bücher" }, to: { page: "books" } },
    { label: { en: "About", fa: "درباره من", de: "Über mich" }, to: { page: "about" } },
    { label: { en: "Contact", fa: "تماس", de: "Kontakt" }, to: { page: "contact" } },
    {
      label: { en: "Instagram", fa: "اینستاگرام", de: "Instagram" },
      to: { url: "https://www.instagram.com/example" },
    },
    {
      label: { en: "Mastodon", fa: "ماستودون", de: "Mastodon" },
      to: { url: "https://mastodon.social/@example" },
    },
    {
      label: { en: "Goodreads", fa: "گودریدز", de: "Goodreads" },
      to: { url: "https://www.goodreads.com/example" },
    },
  ],
};

/** The sample site of every template: what the sandbox loads. */
export const SAMPLES: SampleSites = {
  personal: PERSONAL,
  company: COMPANY,
};
