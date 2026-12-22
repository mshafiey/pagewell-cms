import { z } from "zod";

// The one list of services whose player may be shown on a site. A new service = one new entry here,
// no other code. Each entry follows the service's own embed documentation (iframe only, no script of theirs):
// YouTube developers.google.com/youtube/player_parameters, Vimeo help "Embedding videos", Spotify
// developer.spotify.com/documentation/embeds, Castbox help center "How to custom the embed player".

export type EmbedShape = "video" | "audio";

export interface EmbedService {
  /** The service's name as people know it. */
  name: string;
  shape: EmbedShape;
  /** Host names of links people paste (without "www." or "m."). */
  hosts: readonly string[];
  /** The host of the player frame (the page's CSP `frame-src`). */
  frameHost: string;
  /** The id in a pasted link ("<id>" or "<kind>/<id>"), or null when the link is not an item or a list. */
  idOf(path: string, param: (name: string) => string | null, host: string): string | null;
  /** The player address of an id; null when the id is not this service's. It loads after the visitor's click, so it may start playing. */
  player(id: string): string | null;
  /** The public address of an id (the link without script, Markdown). */
  link(id: string): string;
}

const SPOTIFY_KINDS = "track|episode|show|playlist|album";

export const EMBED_SERVICES = {
  youtube: {
    name: "YouTube",
    shape: "video",
    hosts: ["youtube.com", "youtu.be", "youtube-nocookie.com"],
    frameHost: "www.youtube-nocookie.com",
    // A bare "/<id>" is a video only on the short host: on youtube.com it is a site page ("/playlist", "/premium").
    idOf(path, param, host) {
      const list = param("list");
      if (path === "/playlist") return list ? `list/${list}` : null;
      if (path === "/watch") return param("v");
      const form =
        host === "youtu.be"
          ? /^\/([A-Za-z0-9_-]{6,20})$/
          : /^\/(?:shorts|live|embed)\/([A-Za-z0-9_-]{6,20})$/;
      return form.exec(path)?.[1] ?? null;
    },
    player(id) {
      const list = /^list\/([A-Za-z0-9_-]{10,64})$/.exec(id)?.[1];
      if (list) return `https://www.youtube-nocookie.com/embed?listType=playlist&list=${list}&autoplay=1`;
      // Up to 30, not 20: older stored ids were checked with that length and must keep playing.
      return /^[A-Za-z0-9_-]{6,30}$/.test(id)
        ? `https://www.youtube-nocookie.com/embed/${id}?autoplay=1`
        : null;
    },
    link: (id) =>
      id.startsWith("list/")
        ? `https://www.youtube.com/playlist?list=${id.slice(5)}`
        : `https://www.youtube.com/watch?v=${id}`,
  },
  vimeo: {
    name: "Vimeo",
    shape: "video",
    hosts: ["vimeo.com", "player.vimeo.com"],
    frameHost: "player.vimeo.com",
    // "/123456789", or an unlisted video "/123456789/0a1b2c3d4e".
    idOf(path, param) {
      const m = /^\/(?:video\/)?(\d{4,30})(?:\/([a-f0-9]{6,20}))?$/.exec(path);
      const hash = m?.[2] ?? param("h");
      return m ? (hash ? `${m[1]}/${hash}` : (m[1] ?? null)) : null;
    },
    player(id) {
      const m = /^(\d{4,30})(?:\/([a-f0-9]{6,20}))?$/.exec(id);
      return m ? `https://player.vimeo.com/video/${m[1]}?${m[2] ? `h=${m[2]}&` : ""}autoplay=1` : null;
    },
    link: (id) => `https://vimeo.com/${id}`,
  },
  spotify: {
    name: "Spotify",
    shape: "audio",
    hosts: ["open.spotify.com"],
    frameHost: "open.spotify.com",
    idOf(path) {
      const m = new RegExp(`^/(?:intl-[a-z]{2}/)?(?:embed/)?(${SPOTIFY_KINDS})/([A-Za-z0-9]{22})$`).exec(
        path,
      );
      return m ? `${m[1]}/${m[2]}` : null;
    },
    player: (id) =>
      new RegExp(`^(${SPOTIFY_KINDS})/[A-Za-z0-9]{22}$`).test(id)
        ? `https://open.spotify.com/embed/${id}`
        : null,
    link: (id) => `https://open.spotify.com/${id}`,
  },
  castbox: {
    name: "Castbox",
    shape: "audio",
    hosts: ["castbox.fm"],
    frameHost: "castbox.fm",
    // An episode ends in "-id<show>-id<episode>", a show in "id<show>"; the player address has both as folders.
    idOf(path) {
      const episode = /(?:-|\/)id(\d{1,20})(?:-|\/)id(\d{1,20})$/.exec(path);
      if (episode) return `id${episode[1]}/id${episode[2]}`;
      const show = /(?:-|\/)id(\d{1,20})$/.exec(path);
      return show ? `id${show[1]}` : null;
    },
    player: (id) =>
      /^id\d{1,20}(\/id\d{1,20})?$/.test(id)
        ? `https://castbox.fm/app/castbox/player/${id}?v=4.1.190428&autoplay=0`
        : null,
    link: (id) => `https://castbox.fm/app/castbox/player/${id}`,
  },
} as const satisfies Record<string, EmbedService>;

export type EmbedProvider = keyof typeof EMBED_SERVICES;
export const EMBED_PROVIDERS = Object.keys(EMBED_SERVICES) as [EmbedProvider, ...EmbedProvider[]];
/** Every stored embed id: "<id>" or "<kind>/<id>". The service's `player` checks the rest. */
export const EMBED_ID_PATTERN = /^[A-Za-z0-9_-]{1,64}(\/[A-Za-z0-9_-]{1,64})?$/;
/** The player hosts, for the public page's CSP. */
export const EMBED_FRAME_HOSTS: string[] = EMBED_PROVIDERS.map(
  (p) => `https://${EMBED_SERVICES[p].frameHost}`,
);

/** The services' names, for messages and form labels. */
export const EMBED_NAMES = EMBED_PROVIDERS.map((p) => EMBED_SERVICES[p].name).join(", ");
export const EMBED_REFUSED = `This link cannot be shown as a player. Paste a link to a video, an episode, a track or a list on one of: ${EMBED_NAMES}`;

export interface EmbedRef {
  provider: EmbedProvider;
  embedId: string;
}

export const EMBED_LINK_MAX = 300;
// An http(s) address without a user name: host, path, query.
// No `URL` here: this package builds with no DOM or Node types.
const LINK = /^https?:\/\/([a-z0-9.-]+)(\/[^?#\s]*)?(?:\?([^#\s]*))?(?:#\S*)?$/i;

/** A pasted link → the service and the id, or null (another site, or not an item or a list). */
export function embedFromLink(link: string): EmbedRef | null {
  // The length first: nothing below may work on a long text (the CPU limit of a request).
  const m = link.length <= EMBED_LINK_MAX ? LINK.exec(link.trim()) : null;
  if (!m) return null;
  const host = (m[1] ?? "").toLowerCase().replace(/^(www|m)\./, "");
  let path = m[2] ?? "";
  while (path.endsWith("/")) path = path.slice(0, -1);
  const pairs = (m[3] ?? "").split("&").map((pair) => pair.split("="));
  const param = (name: string) => pairs.find(([key]) => key === name)?.[1] ?? null;
  for (const provider of EMBED_PROVIDERS) {
    const service: EmbedService = EMBED_SERVICES[provider];
    if (!service.hosts.includes(host)) continue;
    const embedId = service.idOf(path, param, host);
    if (embedId && EMBED_ID_PATTERN.test(embedId) && service.player(embedId)) return { provider, embedId };
  }
  return null;
}

export interface EmbedPlayer {
  name: string;
  shape: EmbedShape;
  /** The player frame's address: loaded only after the visitor's click. */
  src: string;
  /** The item on the service's own site. */
  link: string;
}

/** What to show for a stored embed; null when the service or the id is not known (it is then left out). */
export function embedPlayer(provider: unknown, embedId: unknown): EmbedPlayer | null {
  if (typeof provider !== "string" || typeof embedId !== "string") return null;
  if (!Object.hasOwn(EMBED_SERVICES, provider) || !EMBED_ID_PATTERN.test(embedId)) return null;
  const service: EmbedService = EMBED_SERVICES[provider as EmbedProvider];
  const src = service.player(embedId);
  return src ? { name: service.name, shape: service.shape, src, link: service.link(embedId) } : null;
}

/** A link in an `embed` block: kept as pasted, shown through `embedFromLink`. */
// Pure: the admin uses `embedFromLink` in the browser, and its bundler then leaves Zod out.
export const EmbedLinkSchema = /* @__PURE__ */ z
  .string()
  .trim()
  .max(EMBED_LINK_MAX)
  .refine((link) => embedFromLink(link) !== null, { message: EMBED_REFUSED });
