# 0088 Read many items by id in one query

- Status: accepted
- Date: 2026-12-23

## Context

A plugin that checks many items before one step reads them one by one with `getItem`: one query each.
Making a collection of 40 works live reads 40 drafts, plus the publish itself, and passes the 50
database queries a Cloudflare Worker may make on the free plan.

## Options

1. `listItems` with a filter by id: mixes a list (newest first, a limit) with a read by id.
2. `getItems(deps, actor, type, ids)`: one query, the same rules as `getItem`.
3. The item reader of public pages: published items only, not drafts.

## Decision

Option 2.

- One `select … where type = ? and id in (…)`, without items in the trash, with the type's `edit`
  permission, as `getItem`.
- The answer follows the order of `ids`; an unknown id, one of another type or one in the trash is left out
  (the caller compares lengths when it must have all). Repeated ids count once.
- At most `ITEMS_BY_ID_MAX` (90) ids per call, under the 100 bound values some drivers allow; more is a
  `validation` error. No ids: no query.

## Consequences

- A plugin reads up to 90 drafts for one query; more takes a call per 90.
- The AI needs no new tool: plugins use it inside their own tools and routes.
