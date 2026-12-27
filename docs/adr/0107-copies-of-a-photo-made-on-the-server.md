# 0107 Copies of a photo made on the server

- Status: proposed
- Date: 2026-12-27

## Context

The smaller copies of a photo (480, 960 and 1600 px wide) are made only in the browser of the person who uploads
(ADR 0040). So the copies depend on the way a photo came in:

- a photo from the AI (an https address, a file for a draft, the upload link) has none;
- a photo stored before ADR 0040 has none;
- a browser that cannot write the photo's type makes none.

A gallery site showed what that costs: a list of 24 small cards loaded 53 MB, because the page had only the full
photo to give. The owner of a site is not technical and cannot know which way of uploading is "the right one".

ADR 0040 refused resizing on the server for two reasons: the CPU limit of a Worker, and no paid service by default.
Cloudflare now has an Images binding: a Worker hands over the bytes and gets the resized picture back, and the work
is not the Worker's CPU time. The first 5,000 resizes a month are free.

## Options

1. Stay with the browser only, and tell people to upload in the admin: the cause stays, and the AI's photos stay slow.
2. Resize when a page asks for a size (an address with a width): every list of every visitor depends on the host's
   image service, and a copy that fell out of its cache is made, and counted, again.
3. A new optional port: the server makes the copies once, when the photo is stored, and keeps them as files.

## Decision

Option 3.

- A new port, `PictureSizes`, with one call: a photo's bytes, its type and a width in; the narrower copy in the same
  type out. It is optional in `Platform`. Core has no platform code and no new dependency.
- `uploadMedia` and `replaceMediaFile` call `makeCopies` after the photo is stored and its row is written. Every way
  in passes these two functions: the admin, an app's form, the AI's three ways, the upload link, a new version.
- A copy is made for each width of `MEDIA_VARIANT_WIDTHS` narrower than the photo, as in ADR 0040. The width is
  claimed in the row before the file is written, with the same statement the browser's copy uses, so a width is
  stored once and the two ways never write the same file. A browser that sends a copy afterwards gets the 409 it
  already handles.
- A copy that fails, is not of the photo's type, or is larger than the photo is left out and logged. The upload
  never fails because of a copy: the photo is stored first.
- The copies are made inside the request, not after the reply: the answer then says which copies exist, the admin
  shows them at once, and nothing is lost when the host stops work after the reply.
- Without the port nothing changes: the browser makes the copies (ADR 0040).
- On Workers the adapter builds the port from the Images binding (`IMAGES`) when the site's Wrangler config has
  one. JPEG, PNG and WebP; AVIF is read only on Cloudflare's Enterprise plan, so an AVIF photo keeps the copies of
  its uploader's browser. The Node adapter has no port yet.
- A copy is counted in the storage quota as before (ADR 0040).

## Consequences

- A photo has its copies whoever uploads it, so a page never has only the full photo to give.
- An upload takes longer by the time of the resizes, which run side by side.
- A site on Cloudflare that adds the binding uses Cloudflare Images: 5,000 resizes a month are free, each copy is
  one resize, made once. Over the limit on the free plan the binding refuses; the photo is then stored without
  copies, and nothing is charged.
- Not in this step: a size for long lists (240 px), a page that says how wide it shows a photo, copies for the
  photos already stored, and the admin's Photos page keeping the full photo. Each is its own change.
