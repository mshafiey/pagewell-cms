import { photoRef, type SamplePhoto } from "@pagewell/core/sandbox";

// The personal sample's photos (Pexels licence, ids 9183718, 9159926, 19905182, 8549590). The files
// ship with the admin as `samples/personal/*.webp` (read through `Assets`).

const photo = (n: number, file: string, height: number, alt: SamplePhoto["alt"]): SamplePhoto => ({
  ref: photoRef(n),
  file: `personal/${file}`,
  width: 1600,
  height,
  alt,
});

export const PHOTOS = {
  hiker: photo(1, "hiker", 1067, {
    en: "A hiker with a backpack looks over a green valley, a lake and mountains",
    fa: "کوهنوردی با کوله‌پشتی به دره‌ای سبز، یک دریاچه و کوه‌ها نگاه می‌کند",
    de: "Ein Wanderer mit Rucksack blickt über ein grünes Tal, einen See und Berge",
  }),
  trail: photo(2, "trail", 1068, {
    en: "A walker on a narrow path through a summer meadow below rocky peaks",
    fa: "رهگذری در راهی باریک میان چمنزار تابستانی، زیر قله‌های سنگی",
    de: "Jemand wandert auf einem schmalen Pfad durch eine Sommerwiese unter felsigen Gipfeln",
  }),
  desk: photo(3, "desk", 1067, {
    en: "Writing in a notebook on a wooden desk with a laptop, glasses and a cup",
    fa: "نوشتن در دفترچه روی میز چوبی کنار لپ‌تاپ، عینک و فنجان",
    de: "Schreiben in ein Notizbuch an einem Holztisch mit Laptop, Brille und Tasse",
  }),
  books: photo(4, "books", 2400, {
    en: "Glasses and a steaming mug on a stack of books by a rainy window",
    fa: "عینک و لیوانی بخارآلود روی کتاب‌ها کنار پنجره‌ای بارانی",
    de: "Brille und dampfende Tasse auf einem Bücherstapel an einem verregneten Fenster",
  }),
};

export const PERSONAL_PHOTOS: SamplePhoto[] = Object.values(PHOTOS);
