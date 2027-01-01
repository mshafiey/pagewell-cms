---
"@pagewell/core": patch
"@pagewell/server": patch
---

Pages read far fewer database rows on a site with many photos or items: photos are found by their id, and the counts of a list's filters are kept until the published site changes.
