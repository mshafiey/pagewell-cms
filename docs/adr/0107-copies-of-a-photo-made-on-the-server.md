# 0107 Copies of a photo made on the server

- Status: proposed
- Date: 2026-12-27
- Changes: [ADR 0040](0040-responsive-photo-sizes.md) (who makes the copies, their widths, how the quota counts them)

## Context

The smaller copies of a photo (480, 960 and 1600 px wide) were made only in the browser of the person who uploads
(ADR 0040). So the copies depended on the way a photo came in, and three ways gave three results:

- the admin's Photos page shrank the photo itself to 1600 px and WebP, then made 480 and 960;
- an app's form and the photo picker kept the photo and made the copies;
- a photo from the AI (an https address, a file for a draft, the upload link) had none, and neither had a photo
  stored before ADR 0040.

A page also could not say how wide it shows a photo: every `pw.picture` told the browser "the page column".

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

Option 3, in five parts.

**The server makes the copies.**

- A new port, `PictureSizes`, with one call: a photo's bytes, its type and a width in; the narrower copy in the same
  type out. It is optional in `Platform`. Core has no platform code and no new dependency.
- `uploadMedia` and `replaceMediaFile` call `makeCopies` after the photo is stored and its row is written. Every way
  in passes these two functions: the admin, an app's form, the AI's three ways, the upload link, a new version.
- The width is claimed in the row before the file is written, with the same statement the browser's copy uses, so a
  width is stored once and the two ways never write the same file.
- A copy that fails, is not of the photo's type, or is larger than the photo is left out and logged. The upload
  never fails because of a copy: the photo is stored first.
- The copies are made inside the request, not after the reply: the answer then says which copies exist, the admin
  sends only the missing ones, and nothing is lost when the host stops work after the reply.
- On Workers the adapter builds the port from the Images binding (`IMAGES`) when the site's Wrangler config has
  one. JPEG, PNG and WebP; AVIF is read only on Cloudflare's Enterprise plan, so an AVIF photo keeps the copies of
  its uploader's browser. A JPEG or WebP copy is written at quality 82, the value of the browser's copies. The Node
  adapter has no port yet.
- Without the port nothing changes: the browser makes the copies (ADR 0040).

**Four widths: 240, 480, 960, 1600.** 240 is new, for a long list and a small picture. A copy is made only narrower
than the photo.

**The photo itself is kept.** The admin sends a photo as it is, from the Photos page as from the photo picker. Only
a file over the library's 5 MB, or of a type the library does not take, is drawn again in the browser: as WebP, at
its own width first, then at 5000, 4000, 3200, 2400 and 1600 px until it fits. The browser draws copies only for
the widths the server's answer does not list.

**A place says how wide it shows a photo.** `pw.picture` stays the page column. `pw.pictureHalf` (beside a text),
`pw.pictureCard` (a card in a grid) and `pw.pictureSmall` (a long list) write their own `sizes`, so the browser
takes the smallest stored copy that is sharp there. The starter theme uses them. A page shares its 1600 px copy
(`og:image`) when there is one.

**The photos already stored get their copies.** A job in every `runJobs` call looks at the library from the oldest
photo on and makes the missing copies of at most three photos per call. It remembers where it is in one KV key;
when it reaches the end it rests for a week and then looks again, so a copy that failed once gets another try.
With no port it does nothing; with the library done it costs one key read. A call that made a copy raises the
site version, so the stored pages, which list a photo's copies, are drawn again.

**The quota counts what is stored.** A new column, `media.variant_bytes`, holds the bytes of a photo's copies. Usage
is `size + variant_bytes`. Before, each copy counted as its photo's size: with four copies a 5 MB photo would have
counted 25 MB for about 0.4 MB of copies. The migration counts the copies already stored as before. A copy made
by the server is counted and never refused; a copy from the browser is checked against the quota with its own size.

## Tried on Cloudflare (2026-12-27)

One throwaway Worker with the Images binding on a free-plan account, the adapter's calls, then deleted.

| Photo                | Copy | Bytes   | Time in the binding |
| -------------------- | ---- | ------- | ------------------- |
| JPEG 3400 px, 5.0 MB | 240  | 6,721   | 250 ms              |
|                      | 480  | 23,021  | 518 ms              |
|                      | 960  | 79,695  | 257 ms              |
|                      | 1600 | 265,812 | 246 ms              |
| JPEG 1263 px, 0.8 MB | 240  | 7,055   | 117 ms              |
| WebP 1263 px (q 82)  | 480  | 24,152  | about 250 ms        |
| PNG 1263 px          | 480  | 115,424 | 136 ms              |

- The binding works on the free plan. A width over the photo's gives the photo's own width (`scale-down`).
- Without a quality a 480 px WebP copy was 168,666 bytes: seven times the size at quality 82.
- The copy keeps the type that was asked for.

## Consequences

- A photo has its copies whoever uploads it, and the full photo stays for a zoom or a print.
- A list of cards asks for cards: with the copies of the first table row, 24 cards are about 0.6 MB, not 53 MB.
- An upload takes longer by the time of the resizes, which run side by side: about half a second.
- A site on Cloudflare that adds the binding uses Cloudflare Images: 5,000 resizes a month are free, each copy is
  one resize, made once: about 1,250 new photos a month. Over the limit on the free plan the binding refuses; the
  photo is then stored, the browser of a person makes the copies, and nothing is charged.
- The library holds more files: up to four copies a photo. They are small beside the photo.
- A site without the port (Node, or a Worker without the binding) behaves as before, with a 240 px copy more.
- A theme that prints every photo with `pw.picture` still works; its cards load the copy of the page column.
- Left open: a port for the Node adapter.
