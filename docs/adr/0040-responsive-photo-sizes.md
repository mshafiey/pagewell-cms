# 0040 Responsive photo sizes made in the browser

- Status: proposed
- Date: 2026-12-20

## Context

Public pages sent every visitor the full photo. A phone on a slow line loaded a 1600 px gallery
photo to show it 400 px wide. The media module already stores smaller copies ("variants") of the
fixed widths 480, 960 and 1600 next to the original, counts them in the quota and serves them, but
nothing made them and no page used them.

The Cloudflare free plan gives a Worker under 10 ms CPU per request: resizing there is not
possible. The core must also run on Node with no image library and no paid service.

## Options

1. Resize on the server (an image library, or the host's paid image service): too much CPU for
   a Worker, a new dependency, or a cost by default.
2. Resize in the admin's browser at upload time and store the copies through the existing
   `PUT /media/:id/variants/:width` route: no server CPU, no dependency, works on every adapter.
3. Leave it to themes: every theme would solve the same problem again, and none can resize.

## Decision

Option 2.

- The admin draws the copies on a canvas (`createImageBitmap`, `OffscreenCanvas`) right after it
  reads the photo: each width of `MEDIA_VARIANT_WIDTHS` (480, 960, 1600) narrower than the
  original (`variantWidthsFor`), ratio kept, in the original's type. The original is kept as is.
- A copy the browser cannot encode in the original's type (AVIF in most browsers), or one not
  smaller than the original, is skipped. A refused copy (quota, the 15-minute window) ends the
  copies but never the upload. The server rules stay: only the uploader, soon after the upload,
  once per width, never larger than the original, counted in `media.quota`.
- A canvas holds pixels only, so a copy never carries EXIF data such as the place it was taken.
- The address rule of a copy (`variantKey`) moves to `@pagewell/schemas`, so core (storage) and
  the page renderer (`mediaSrcset`) cannot drift apart.
- The renderer writes `srcset` (each copy and the original with its width) and one fixed
  `sizes` (`PHOTO_SIZES`: the page column, at most 1040 px) on platform photos (`pw.picture`),
  post card covers and rich-text images. A photo without copies keeps a plain `src`. Themes get
  `photo.srcset` and `cover.srcset` in the site data and may write their own `sizes`.
- Rich text checks every `srcset` candidate as a safe address; one bad candidate drops the
  `srcset` and the plain `src` stays.
- AI uploads (MCP tools, the upload link, a photo from an https address) get no copies: the
  server does not resize, so their pages use the original. AI keeps adding photos to drafts only.

## Consequences

- Phones load a copy of about a tenth of the bytes; no request does more work than before.
- Photos uploaded before this change, by the AI, or as AVIF show the original until the owner
  replaces the file in the admin (a replace starts a new 15-minute window).
- The admin's media screen calls `uploadImage`; until that screen exists, nothing in the admin
  makes copies.
- Later idea, not built: an optional adapter hook for the host's own image service, and an
  admin action to make copies for older or AI photos.
