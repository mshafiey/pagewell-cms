import { photoRef, type SamplePhoto } from "@pagewell/core/sandbox";

// The company sample's photos (Pexels licence, ids 4348404, 8518623, 450035, 3931447, 1181675,
// 3183150, 3153201). The files ship with the admin as `samples/company/*.webp` (read through `Assets`).

const photo = (n: number, file: string, height: number, alt: SamplePhoto["alt"]): SamplePhoto => ({
  ref: photoRef(n),
  file: `company/${file}`,
  width: 1600,
  height,
  alt,
});

export const PHOTOS = {
  designer: photo(1, "designer", 1087, {
    en: "A designer browsing sketches on a laptop at a bright desk with flowers",
    fa: "طراحی که پشت میزی روشن با گل، طرح‌ها را روی لپ‌تاپ مرور می‌کند",
    de: "Eine Person sieht an einem hellen Schreibtisch mit Blumen Entwürfe auf dem Laptop durch",
  }),
  meeting: photo(2, "meeting", 1067, {
    en: "A small team talking around a table in a meeting",
    fa: "تیمی کوچک که دور یک میز در جلسه گفتگو می‌کنند",
    de: "Ein kleines Team im Gespräch an einem Besprechungstisch",
  }),
  openSign: photo(3, "open-sign", 1067, {
    en: "A laptop and a screen showing a “We’re open” sign on a desk",
    fa: "یک لپ‌تاپ و یک نمایشگر با تابلوی «باز است» روی میز",
    de: "Ein Laptop und ein Bildschirm mit einem „Geöffnet“-Schild auf einem Schreibtisch",
  }),
  office: photo(4, "office", 1067, {
    en: "A bright, tidy office with desks and plants",
    fa: "دفتری روشن و مرتب با میز و گیاه",
    de: "Ein helles, aufgeräumtes Büro mit Schreibtischen und Pflanzen",
  }),
  developer: photo(5, "developer", 1068, {
    en: "A developer writing code on a laptop in front of two large screens",
    fa: "برنامه‌نویسی که جلوی دو نمایشگر بزرگ روی لپ‌تاپ کد می‌نویسد",
    de: "Eine Person programmiert am Laptop vor zwei großen Bildschirmen",
  }),
  teamwork: photo(6, "teamwork", 1068, {
    en: "A team working together at a long table with laptops and tablets, seen from above",
    fa: "تیمی که دور یک میز بلند با لپ‌تاپ و تبلت با هم کار می‌کنند، از بالا",
    de: "Ein Team arbeitet mit Laptops und Tablets an einem langen Tisch, von oben gesehen",
  }),
  team: photo(7, "team", 1067, {
    en: "A small, smiling team looking at a laptop together in a bright office",
    fa: "تیمی کوچک و خندان که در دفتری روشن با هم به یک لپ‌تاپ نگاه می‌کنند",
    de: "Ein kleines, lächelndes Team schaut in einem hellen Büro gemeinsam auf einen Laptop",
  }),
};

export const COMPANY_PHOTOS: SamplePhoto[] = Object.values(PHOTOS);
