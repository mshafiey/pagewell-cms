import { PHOTOS } from "./company.photos.js";

// Small builders shared by the languages of Orbita's About and Pricing pages.

export const mosaic = {
  photos: [PHOTOS.office, PHOTOS.team, PHOTOS.meeting].map((p) => ({ mediaId: p.ref })),
};
// A player of another site (loads on click): the open film "Big Buck Bunny".
export const film = { items: [{ link: "https://www.youtube.com/watch?v=aqz-KE-bpKQ" }] };
export const job = (title: string, meta: string, href: string, label: string) => ({
  title,
  meta,
  link: { label, href },
});

export const row = (label: string, ...values: string[]) => ({ label, values: values.join(" | ") });
