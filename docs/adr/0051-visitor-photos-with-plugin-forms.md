# 0051 Visitor photos with plugin forms

- Status: proposed
- Date: 2026-12-20

## Context

A reader's tip often comes with a photo, an enquiry with a picture of a work. Plugin visitor forms
take JSON only (ADR 0030). Photos from strangers carry hidden data (location, camera serial) and can
be anything but a photo. The media library is public and its purge rules are for published media;
a visitor's photo must not become public, and must go when its entry is purged.

## Options

1. Visitors upload into the media library: public at once, and a purge of tips could meet published media.
2. Base64 photos inside the JSON body: a third larger, and every plugin checks them on its own.
3. Core takes `multipart/form-data` for forms that declare photos, checks and strips them, and keeps
   them in the plugin's own storage prefix next to the entry.

## Decision

Option 3: `photos: { max, maxBytes, permission }` on `forms.public`.

- **Request.** `multipart/form-data` with `payload` (the usual `{ fields, captchaToken }` JSON) and
  up to `max` (1 to 3) `photo` files. The server reads at most the form's JSON cap plus `max ×
  maxBytes` plus 16 KiB before parsing. A form without photos refuses multipart.
- **Checks, in order.** Plugin on and form open, the JSON and fields as before, then the photos:
  count, size (64 KiB to 5 MiB each, default 2 MiB) and type by their bytes (JPEG, PNG, WebP only:
  no SVG, PDF or AVIF). Then the captcha, the trap field and the form's hourly limit: one entry counts
  once, with or without photos.
- **Storage.** `stripMetadata` (the media library's) removes location and camera data without
  decoding pixels. Photos go to `plugins/<prefix>/<form>/<entry id>-<n>.<ext>`, outside `media/`, so
  they are never served publicly and no media purge meets them; file stores accept these keys only in
  that exact form. The row keeps their names in a `photos TEXT` column (checked at start). If the row
  cannot be written, the photos are removed.
- **Reading.** `listFormEntries` gives `photos` (names). People with the form's `permission` (never the
  AI) get a photo at `GET /api/admin/plugins/<id>/forms/<form>/photos/<name>`: `private, no-store`,
  `nosniff`, a sandboxing CSP.
- **Purge.** `purgeFormEntries` removes the photos of the entries it deletes (it needs `storage`, which
  job deps have).

## Consequences

- A news tip or a gallery enquiry can carry photos with no plugin upload code.
- Pixel size is not checked (no decoding): a photo is at most a few MiB, and only people with the
  permission open it.
- Moving a visitor's photo into the media library (for a post cover) is a later, explicit step by a person.
