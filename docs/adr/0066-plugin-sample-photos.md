# 0066 Plugin sample photos

- Status: accepted
- Date: 2026-12-22

## Context

A plugin's sample could not show a picture, so a business whose items need a photo had no sample items.
Also, core's own sample site refused to start when its photo files were not installed, and they never
were: core stays small and ships no pictures.

## Options

1. Ship the pictures in `@pagewell/assets`: every site downloads megabytes that most never use.
2. The plugin carries the bytes in its code: they count toward the Worker's size limit.
3. The plugin names its photos; the site ships the files as static assets, read through `Assets`.

## Decision

Option 3.

- `ctx.samples.photos([...])` lists 1 to 12 photos: a `ref` from `samplePhotoRef(n)`, a file name, the
  size and an alt text in every locale. All of it is checked at start, like the other samples.
- The files are `samples/<plugin id>/<file>.webp`, `-960` and `-480`: the folder keeps plugins apart.
- The ref stands for the media id in sample items, in blocks of sample pages and as a sample post's
  `cover`. It works like the item refs of ADR 0064 and only inside its own plugin.
- The photos load into the media library with the sample and leave with it.
- A photo whose files are missing or not WebP is left out and logged once; the sample still loads. The
  site then draws it like a deleted photo: no picture. This holds for core's own sample photos too.

## Consequences

- `PluginSamples` has a `photos` list and `sampleItemRows` needs `mediaIds`: a breaking change for
  direct callers in 0.x.
- The AI needs no new tool: it sees the photos in `list_media`, like any media.
- A wrong file name fails no start, because core cannot see the files then. A plugin that ships
  files should check them in its own tests.
