# 0074 Forms for sections come from the block schemas

- Status: accepted
- Date: 2026-12-22

## Context

A person could look at the website preview and take changes back, but only the AI could change the words of a
section. There are more than forty kinds of section, each with its own Zod schema. The admin imports only
types from the schemas package, so it does not know their fields at run time.

## Options

1. One hand-made form per kind: precise, but every new block or field needs admin work.
2. The server sends the fields of a kind: a JSON Schema costs milliseconds of the 10 ms a request may use.
3. A test builds the list of inputs from the schemas into a generated file of the admin, as the AI's "pages"
   guide is built.

## Decision

Option 3: `section-fields.gen.ts`, drawn by `DataForm` (ADR 0073).

- A save is `set_section` changes in the site preview (ADR 0021), as the AI makes them: one step, with the `rev`
  the person saw. Undo, Apply and "Go back" need nothing new. When the page changed meanwhile nothing is
  saved, and the form shows the newer section with the typed words on top (`onTopOf`; Business and voice too):
  - What only one side changed is kept, input by input, also inside a group.
  - The entries of a list are compared by place and never mixed: each is taken whole from the side that changed
    it, and those either side added at the end are all kept. When both sides changed the same place (a removed
    or moved entry changes every place after it), the list is not merged.
  - Where both changed the same input, or a list that is not merged, the form has this person's and the message
    shows the newer words, so nobody's words are replaced unseen.
  - Limits: two people who change different inputs of one card get the whole list as a question, and when one
    side puts an entry in the middle while the other adds one at the end, the order at the end may differ.
- Words, links and entries of a list change in the language on show only. A photo, number, switch or choice of the
  section itself also changes in each other language that had the same value; a photo inside an entry does not.
- While a section holds unsaved words the rest of the screen waits (`inert`), so no reload covers them.
- The forms of apps are drawn by `DataForm` too: `dataFields` turns the fields an app declares into its inputs.

## Consequences

- A new core block gets its form when the test writes the file again; until then the test fails. The test also
  names every field without an input, so a new one is never left out unseen.
- Not in the forms yet: adding a section, which list or category a section shows, the numbers of a chart, the
  rows of the website's lists, and the words of sections from apps. The AI changes those.
- The preview only shows; a click on a section in it does not open the form.
