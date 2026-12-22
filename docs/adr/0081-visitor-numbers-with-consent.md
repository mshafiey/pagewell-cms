# 0081 Visitor numbers as a plugin, with consent for Google

- Status: accepted
- Date: 2026-12-22

## Context

Almost every website wants to know how many people visit it. `@pagewell/plugin-analytics` had settings for
two counters but added only Cloudflare's: Google Analytics 4 (GA4) needs a setup script, and head tags
allow no inline code (ADR 0038). GA4 also sets cookies, so the visitor must agree before it loads.

The app is off by default, and the guides of an app that is off are hidden from the AI. So the AI could not
tell an owner who asks for visitor numbers that the site already has an app for that.

## Options

Where it lives:

1. In core, because most sites want it. Core would name two companies, and every site would carry their code.
2. The plugin that exists, in this repository: a site adds it with one line.

How the page asks for consent:

1. Allow inline code in head tags: a hash or nonce in the CSP, and weaker rules for every plugin.
2. Put the consent script in `@pagewell/assets`: core would ship a script for one plugin.
3. Each site copies the script into its `assets/` folder: more than one line, and copies get old.
4. A plugin brings its own script files and the site serves them.

## Decision

- **Place:** option 2. Core knows no provider.
- **Script files:** option 4, because any plugin with a small script needs it. `head.add` takes `scripts`: 1 to 5
  files, name to code, checked at start. The site serves them at
  `/api/public/plugins/<id>/scripts/<name>.js`, and a tag names one with `pluginScriptPath`. The CSP stays
  as it is: the file comes from the site itself.
- A script is fixed code from the installed package. Settings never become part of it: they travel in escaped `data-*`
  attributes. So the file is the same for everybody and is served without a database query, also while the plugin is off.
- **Consent:** with GA4 the page loads only our script. It asks in the language of the page (`<html lang>`), with a yes
  and a no that look alike. It loads Google only after a yes, with every advertising signal off. The answer stays in the
  visitor's browser (`localStorage`). A button at the end of the page asks again. A no stops Google in
  every open tab and deletes its cookies. The question comes back after a year, or when the measurement id changes.
- **Cloudflare** Web Analytics sets no cookies, so it loads without a question.
- **Ids** are checked by strict patterns when they are saved and each time a page is drawn. The script checks the
  measurement id once more.
- **The AI** sees every installed app in `get_site_info` (`apps`: name, what it does, on or off). While the
  app is on, its guide says what to tell the owner. The AI cannot change the settings (ADR 0039).

## Consequences

- The CSP is built once at start, so it opens the hosts of both providers on every site that installs the plugin,
  whichever is in use. The tags still load only the chosen one.
- Head hosts have no wildcards. The plugin names the hosts GA4 is known to use without advertising signals
  (`www.google-analytics.com`, and `region1` for the EU). If Google adds another, the plugin needs an update.
- An owner who chooses GA4 counts fewer visits than there are: only visitors who said yes.
- The plugin gives the technical part of consent. What the privacy page says is the owner's job.
