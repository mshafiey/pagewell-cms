---
"@pagewell/schemas": minor
"@pagewell/render": minor
"@pagewell/core": minor
"@pagewell/admin": minor
---

Responsive photo sizes: public pages write `srcset` and `sizes` for photos with stored smaller copies (platform photos, post card covers, rich-text images) and keep a plain `src` for photos without. The admin can draw the copies in the browser at upload time (`uploadImage`). `variantKey`, `variantWidthsFor` and `scaledHeight` move to `@pagewell/schemas`; the site-data photo gains `srcset`; `@pagewell/render` exports `mediaSrcset` and `PHOTO_SIZES`.
