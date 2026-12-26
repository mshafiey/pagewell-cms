# 0105 Numbers of an app on the first screen

- Status: accepted
- Date: 2026-12-26

## Context

"Your site" shows what waits for a person: approvals and drafts. A visitor's message in an app waits as well, but the person sees it only
when they open that app.

## Options

1. The core counts the new entries of every form inbox: no plugin code, but an app has other things that wait too, such as an unpaid
   invoice.
2. The app draws a card of its own on the first screen: plugin code and its own look on a screen that belongs to the admin.
3. The app gives a number and its words; the admin draws the line.

## Decision

Option 3.

- `ctx.admin.counter({ name, one, many, page, permission, count })`, at most 3 for each plugin. `page` is one of the plugin's own admin
  pages, checked at start.
- `GET /api/admin/plugins/waiting` asks the counters of the apps that are on, at the same time, each only for a person with its
  permission. It answers only numbers above 0.
- A counter that fails or takes longer than 2 seconds is left out and logged, so an app never holds or breaks the first screen.
- The answer is a number with fixed words of the plugin. Nothing a visitor wrote is in it.

## Consequences

- One more request when the first screen opens, with one query for each counter.
- The AI needs nothing new: a plugin that wants to tell it a number has its own MCP tool.
