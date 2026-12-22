import { type EmbedPlayer, embedFromLink, embedPlayer } from "@pagewell/schemas";
import { escapeHtml } from "./escape.js";

/** Words of a click-to-load player, in the page's language. */
export interface EmbedLabels {
  /** On the Play button of a video. */
  video: string;
  /** On the Play button of an audio row. */
  audio: string;
  /** Under the service's name: it plays on the page, after the tap. */
  note: string;
}

const PLAY = `<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M8 5v14l11-7z" fill="currentColor"/></svg>`;

/**
 * A player of another site, click to load. This markup makes no request to the service: the address waits in
 * `data-pw-embed` until the visitor presses Play, then the site script puts a sandboxed frame in place of
 * `.pw-embed-slot`. Without script (feeds, previews) the service's name stays a plain link.
 */
export function renderPlayer(player: EmbedPlayer, labels?: EmbedLabels): string {
  const name = escapeHtml(player.name);
  const open = `<a href="${escapeHtml(player.link)}" rel="noopener noreferrer nofollow">${name}</a>`;
  if (!labels) return `<p class="pw-embed">${open}</p>`;
  const about = `<span class="pw-embed-about"><b>${open}</b><span>${escapeHtml(labels.note)}</span></span>`;
  const label = escapeHtml(player.shape === "video" ? labels.video : labels.audio);
  const button = `<button type="button" aria-label="${label}">${PLAY}</button>`;
  const head = `<div class="pw-embed pw-embed-${player.shape}" data-pw-embed="${escapeHtml(player.src)}" data-title="${name}">`;
  if (player.shape === "video") {
    return `${head}<div class="pw-embed-slot">${button}<span aria-hidden="true">${label}</span></div>${about}</div>`;
  }
  return `${head}<div class="pw-embed-slot">${button}${about}</div></div>`;
}

/** The player of a pasted link; nothing for a link no known service plays. */
export function linkPlayer(link: string, labels: EmbedLabels): string {
  const ref = embedFromLink(link);
  const player = ref && embedPlayer(ref.provider, ref.embedId);
  return player ? renderPlayer(player, labels) : "";
}

/** The site script that starts a player on the visitor's click; written once, on a page that has one. */
export const playerScript = (page: string): string =>
  page.includes(' data-pw-embed="') ? '<script type="module" src="/ui.js"></script>' : "";
