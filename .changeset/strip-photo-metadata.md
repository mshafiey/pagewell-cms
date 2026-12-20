---
"@pagewell/core": minor
---

Uploads and replaced files lose their hidden photo data (EXIF with the GPS location, XMP, IPTC, text comments) before they are stored, without re-encoding: JPEG keeps its colour profile and orientation, PNG and WebP keep every image chunk. `stripMetadata` walks headers only; an odd file is stored unchanged. The saved `size` is now the stored size.
