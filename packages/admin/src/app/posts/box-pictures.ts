import type { Api } from "../core/api";
import { readMedia, thumbnailUrl } from "../media/media.api";
import { partOf } from "./rich-text-to-dom";

/** Gives the photo boxes in `area` that have no picture yet their small picture. A deleted photo gets none. */
export function showPictures(api: Api, area: HTMLElement): void {
  for (const box of area.querySelectorAll("[data-part]:not(:has(img))")) {
    const node = partOf(box);
    if (node?.type !== "image" || !node.attrs?.mediaId) continue;
    readMedia(api, node.attrs.mediaId).then(
      (media) => {
        // Another call may have been faster.
        if (box.querySelector("img")) return;
        const img = document.createElement("img");
        img.src = thumbnailUrl(media);
        img.alt = "";
        box.prepend(img);
      },
      () => {},
    );
  }
}
