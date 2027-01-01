import {
  AppError,
  fixOwnMediaAlt,
  getPost,
  getSettings,
  listMediaWithOrigin,
  newUploadLink,
  type UploadOnce,
  uploadLinkResult,
  uploadMediaFromUrl,
  uploadMediaOnce,
} from "@pagewell/core";
import {
  CreateMediaInputSchema,
  cleanFilename,
  McpUpdateMediaAltInputSchema,
  McpUploadFromUrlInputSchema,
  McpUploadLinkInputSchema,
  McpUploadMediaInputSchema,
  type Media,
  MediaListQuerySchema,
} from "@pagewell/schemas";
import { editorUrl, mediaItem } from "../internal/answers.js";
import { type McpCall, type McpTool, tool } from "../tool.js";

// The same file again: other alt texts sent with it change them only under the rule of `update_media_alt`.
const ALREADY_KEPT =
  "Already in the library: this is the earlier upload of the same file. No new file was added and its alt texts were not changed.";
const ALREADY_NEW_ALT =
  "Already in the library: this is the earlier upload of the same file. No new file was added. Its alt texts are now the ones you sent.";

const libraryUrl = (base: string) => `${base}/media`;

/** What a person would fix on an upload. The file is saved; these never make an error. */
function uploadWarnings(
  media: Media,
  sent: { width: number; height: number },
  siteLocales: readonly string[],
) {
  const out: string[] = [];
  if (media.width && media.height && (media.width !== sent.width || media.height !== sent.height)) {
    out.push(
      `The file is ${media.width}×${media.height} pixels, not ${sent.width}×${sent.height} as sent; ${media.width}×${media.height} is saved.`,
    );
  }
  const has = (locale: string) => media.alt.some((a) => a.locale === locale && a.alt.trim());
  if (!media.alt.some((a) => a.alt.trim())) out.push("no alt text (say what is in the photo)");
  else out.push(...siteLocales.filter((l) => !has(l)).map((l) => `${l}: no alt text in this language`));
  return out;
}

function decodeBase64(data: string): ArrayBuffer {
  try {
    const raw = atob(data);
    const bytes = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
    return bytes.buffer;
  } catch {
    throw new AppError("validation", "dataBase64 is not valid base64");
  }
}

/** The note for an upload of a file that is already in the library. */
function alreadyNote({ existing, altRefused, altChanged }: UploadOnce) {
  if (!existing) return {};
  const message = altRefused ? `${ALREADY_KEPT} ${altRefused}` : altChanged ? ALREADY_NEW_ALT : ALREADY_KEPT;
  return { alreadyInLibrary: true, message };
}

type UploadInput = ReturnType<typeof McpUploadMediaInputSchema.parse>;

async function uploadToDraft({ postId, dataBase64, ...meta }: UploadInput, call: McpCall) {
  const { deps, actor, adminUrl } = call;
  if (postId && (await getPost(deps, actor, postId)).status !== "draft") {
    throw new AppError("forbidden", "Files can only be added for a draft post");
  }
  const bytes = decodeBase64(dataBase64);
  // The same rules as the admin upload: a cleaned file name, extension matches the type, pixel size.
  const filename = cleanFilename(meta.filename);
  const input = CreateMediaInputSchema.safeParse({ ...meta, filename, size: bytes.byteLength });
  if (!input.success) throw new AppError("validation", "Invalid file name, type or size");
  const once = await uploadMediaOnce(deps, actor, input.data, bytes);
  const warnings = uploadWarnings(once.media, meta, (await getSettings(deps)).settings.locales);
  return {
    ...mediaItem(once.media),
    reviewUrl: postId ? editorUrl(adminUrl, "post", postId) : libraryUrl(adminUrl),
    ...alreadyNote(once),
    ...(warnings.length ? { warnings } : {}),
  };
}

export const MEDIA_TOOLS: McpTool[] = [
  tool({
    name: "list_media",
    readOnly: true,
    description:
      "List the media library, newest first: id, file name, alt texts, size, pixel size, and `aiMade` (an AI uploaded it). `search` finds photos by a part of the file name or of an alt text. Use an id in a page block or post. Pass `cursor` from `nextCursor` for more.",
    input: MediaListQuerySchema.strict(),
    handler: async (query, { deps, actor }) => {
      const page = await listMediaWithOrigin(deps, actor, query);
      return { items: page.items.map(mediaItem), nextCursor: page.nextCursor };
    },
  }),
  tool({
    name: "upload_media_to_draft",
    description:
      "Upload an image (max 700 KB, base64). The order for a new post: upload first, then create_draft_post with the ids (`coverMediaId`, body images), then submit_for_review. Returns the media id: use it as `coverMediaId` (create_draft_post, update_draft_post), in a body image (media:<id>), or in a page block's image field (update_draft_page). With `postId` the post must be a draft. Find earlier photos with list_media. The pixel size is read from the file; send `alt` in every site language. The same file again returns the earlier id (`alreadyInLibrary`); new alt texts sent with it replace the old ones only under the rule of update_media_alt.",
    input: McpUploadMediaInputSchema,
    handler: uploadToDraft,
  }),
  tool({
    name: "get_upload_link",
    description:
      "For a photo too big to send (most real photos): a private link for the owner. Give the owner the `url`: they open it on any device and drop one photo (30 minutes, one file). Then call again with the `uploadId`: `done` with the photo (its id, for posts, pages and the logo; then set its alt text with update_media_alt) or `waiting`. If the owner has the photo on the internet, use upload_media_from_url instead.",
    input: McpUploadLinkInputSchema,
    handler: async ({ uploadId }, { deps, actor }) => {
      if (uploadId) {
        const result = await uploadLinkResult(deps, actor, uploadId);
        return result.status === "done"
          ? { status: "done", ...mediaItem({ ...result.media, aiMade: true }) }
          : result;
      }
      const link = await newUploadLink(deps, actor);
      const url = `${deps.config.adminOrigin}/upload/${link.token}`;
      return { url, uploadId: link.uploadId, expiresAt: link.expiresAt };
    },
  }),
  tool({
    name: "upload_media_from_url",
    description:
      "Add a photo from a full https address the owner gave (JPEG, PNG, WebP or AVIF, the normal size cap). Returns the photo's id; then set its alt text with update_media_alt. Only addresses the owner gave you.",
    input: McpUploadFromUrlInputSchema,
    handler: async ({ url }, { deps, actor }) =>
      mediaItem({ ...(await uploadMediaFromUrl(deps, actor, url)), aiMade: true }),
  }),
  tool({
    name: "update_media_alt",
    description:
      "Change the alt texts (what is in the photo) of a photo you uploaded yourself, while no published or scheduled post or page and not the home page design shows it. Any other photo is refused: tell the owner to change the text in the admin panel (Photos). Send every language: the list replaces the old texts.",
    input: McpUpdateMediaAltInputSchema.strict(),
    handler: async ({ id, alt }, { deps, actor, adminUrl }) => {
      const media = await fixOwnMediaAlt(deps, actor, id, alt);
      return { ...mediaItem({ ...media, aiMade: true }), reviewUrl: libraryUrl(adminUrl) };
    },
  }),
];
