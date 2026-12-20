# 0045 List and group inputs in schema forms

- Status: proposed
- Date: 2026-12-20

## Context

Schema screens (ADR 0036) and plugin settings forms (ADR 0039) drew only one-value inputs, so a
setting such as a list of currency codes or an account with several parts kept its stored value and
had to be set through a plugin's own admin route. A second real case now exists (a list of codes and
an account object in one business plugin, sections lists in another), so the form needs both.

## Options

1. Keep refusing them: every plugin writes its own route and screen for a list or an object.
2. Any depth: lists of objects and objects in objects, drawn recursively; a much larger form and
   many more edge cases for a need nobody has yet.
3. One level: a list of plain values and an object of plain values.

## Decision

Option 3.

- `PluginScreenField.kind` gains `list` (`item`: `text`, `number` or `choice`, with `choices` and an
  optional `maxItems`) and `group` (`fields`: one-value fields only). Core checks at start that
  `item` and `maxItems` go with `list`, `fields` with `group`, and `choices` with a choice or a list
  of choices; group field keys are unique.
- `screenFields` makes them from an array of plain values and from an object of plain values, and
  refuses arrays of objects, arrays of booleans and objects in objects. It reads the schema's input
  side (`io: "input"`), so a field that cleans what a person types still gets an input.
- The admin form draws a list as a text box with one entry per line (a tick per choice for a list of
  choices), and a group as a box of its inputs. An empty list or a group whose inputs are all empty
  is left out of the save, so a setting goes back to its default and an optional object is removed.
- The plugin's Zod schema still checks every save; the form only draws inputs.

## Consequences

- A plugin's list and object settings get a form with no admin code.
- Lists of objects (for example rows of a price table) still need the plugin's own route.
- The AI is unchanged: schema screens and settings forms are admin-only (ADR 0039).
