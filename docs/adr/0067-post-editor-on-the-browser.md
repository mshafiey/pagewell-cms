# 0067 Post editor on the browser's own editing

- Status: accepted
- Date: 2026-12-22

## Context

Posts could be written by the AI and approved, but not written or corrected by a person: the admin had no
post editor. A post's text is rich text JSON with a strict list of node types, and owners do not know Markdown.

## Options

1. A text box with Markdown: small, but owners must learn it, and Markdown cannot hold every part of a post
   (cards, boxes, steps to tick off), so a save would lose them.
2. An editor library (TipTap, Lexical): strong, but a large dependency for a small admin.
3. The browser's own editing (`contenteditable`), with our own reader and writer for the JSON.

## Decision

Option 3, in the admin only; core and the stored format do not change.

- The JSON becomes elements one by one, and the elements are read back to JSON after each change. Only known
  node types and marks come out; everything else gives its text alone.
- A part that is not text (a photo, a player, a box) is one block that holds a key, not data. Pasted markup
  cannot bring in a part of its own.
- Photos come from the library or this device, several at once; a player from the address of a service in
  `EMBED_SERVICES`. The other parts (cards, boxes) can only be removed here, and are else kept whole.
- Pasted HTML is parsed without running it, read to JSON and written again before it gets into the text.
- The buttons use `document.execCommand`. It is deprecated, but every browser has it, nothing replaces it,
  and it keeps the browser's undo.
- A save sends the version the person opened (`baseRevision`); a newer one is never overwritten.

## Consequences

- No new dependency; the editor loads only on the post screen.
- Browsers write slightly different elements. The reader accepts the known forms (for example a nested list
  next to its item), and the e2e tests check in Chromium that a post with every part survives an edit.
- If a browser ever drops `execCommand`, only `rich-text-editor.ts` changes.
