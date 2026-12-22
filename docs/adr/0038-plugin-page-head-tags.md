# 0038 Plugin page-head tags

- Status: proposed (extended by [0081](0081-visitor-numbers-with-consent.md): a plugin's own script files, and GA4 with consent)
- Date: 2026-12-20

## Context

Some plugins need a tag in the <head> of live pages, e.g. an analytics counter script. Live pages
send a strict CSP (scripts from the site itself and the captcha host only, never inline) and never
print raw HTML from users (ADR 0009). The plugin's settings (a site token) come from the owner.

## Options

1. Raw head HTML from the plugin: anything goes, including inline script and user text unescaped.
2. A nonce per page for inline scripts: breaks the page cache, and inline code from settings is
   still code from users.
3. An allow-list of tag kinds and attributes, with the hosts declared at start.

## Decision

Option 3.

- `ctx.head.add({ scriptHosts, connectHosts?, tags(settings) })`, once per plugin. Hosts are plain
  DNS names (no scheme, port or wildcard), 1 to 5, checked at start.
- `tags` gets the plugin's settings parsed by its own `settings` schema (`undefined` when unset or
  invalid) and returns up to 5 tags of three kinds (`HeadTagSchema`): an `https:` script file with
  `async`, `defer` and `data-*` attributes; a `meta` with a `name` (no `http-equiv`, not the
  platform's own names such as `viewport` or `robots`); a `preconnect` or `dns-prefetch` link.
  No inline content and no other attributes exist in the schema.
- Core checks every tag on every live page (`pluginHeadTags`): the schema, and the script or link
  host must be one the plugin declared. A throwing plugin or a refused tag adds nothing and is
  logged. Only plugins that are on add tags; the admin preview and the under-construction page get none.
- The renderer writes only the allow-listed attribute names and escapes every value.
- The page CSP adds `https://<host>` to `script-src` (script hosts) and `connect-src` (both) for
  every installed plugin, on or off: the CSP is built once at start, and installing a plugin is
  the site developer's choice.

## Consequences

- `plugin-analytics` adds the Cloudflare Web Analytics script while it is on. GA4 needs an inline
  setup script, which this does not allow; it adds nothing until there is a safe way.
- A plugin that is installed but off still widens the CSP by its hosts.
