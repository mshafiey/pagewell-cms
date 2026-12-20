---
"@pagewell/core": minor
---

Uploads and replaced files lose their hidden photo data (EXIF with the GPS location, XMP, IPTC, text comments) before they are stored, without re-encoding: the colour profile and the Exif orientation stay, and JPEG metadata between progressive scans goes too. `stripMetadata` walks headers only; an odd file is stored unchanged. The saved `size` is now the stored size.
