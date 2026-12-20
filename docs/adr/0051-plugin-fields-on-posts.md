# 0051 Plugin fields on core posts

- Status: proposed
- Date: 2026-12-20

## Context

Some businesses need a few typed fields on ordinary posts: a news site's corrections note, an
embargo flag, a source line. Posts are core content with revisions, translations and a review flow;
a plugin cannot add columns to them, and a plugin content type would duplicate posts.

## Options

1. A JSON column on `posts`: every save of the post rewrites it, and the post's revisions, guards and
   AI write tools all have to learn plugin data.
2. A table of rows per post and plugin, with its own small write path.
3. Plugins keep their own tables: each repeats the permission and post-rights checks.

## Decision

Option 2.

- `ctx.postFields.add({ label, description, schema, fields })`, once per plugin, checked at start
  (`fields` are schema-screen fields, ADR 0036 and 0045).
- Table `post_plugin_fields` (`post_id`, `plugin_id`, `data`, `updated_at`), removed with the post,
  in the content backup and cleared with the sandbox. Migration `0004_post_plugin_fields`.
- `savePostPluginFields`: people only, only while the plugin is on, with the rights of changing the
  post (edit right, not in the trash, a live post only with publish rights); the plugin's schema
  parses the body and the parsed value is stored; a `post.update` audit row.
- Admin: `GET /api/admin/posts/<id>/plugin-fields` and `PUT …/<plugin>`; the Apps list carries each
  plugin's `postFields` form while it is on; the panel draws one box per plugin at `/posts/<id>/fields`.
- AI: `get_post` returns `pluginFields` (label, one-line description, data) for plugins that are on.
  No AI tool writes them, so the AI's rights do not grow.

## Consequences

- A plugin adds a corrections note with no admin or migration code of its own.
- The fields are not in post revisions, and public pages do not show them yet: a theme or structured
  data hook can read them in a later change.
- The admin has no post editor yet; the form is its own page, linked from Approvals.
- The core size budget grows by 2.5 KiB.
