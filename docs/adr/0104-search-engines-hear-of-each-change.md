# 0104 Search engines hear of each change

- Status: accepted
- Date: 2026-12-26

## Context

Search engines look at a small site rarely. IndexNow is a free protocol: one message tells Bing and others which pages are new,
changed or gone. Google does not take part. The message goes to a service outside the site, and it must prove that it comes from the
site, with a key in a file on the site.

## Options

1. A message at each publish: misses pages that open or close without one (ADR 0103), and publishing waits for a slow answer.
2. Compare the pages that are open for search engines with what was told last, in the jobs run.
3. Leave it to the host's tools (a CDN's switch): not on every host, and it does not know which pages are closed.

## Decision

Option 2, with a switch.

- **Off until the owner turns it on** (`tellSearchEngines`, in "Get found"): the site calls an outside service. Only a person changes it.
  The AI sees it in `check_seo` and `get_site_info`.
- The jobs run looks at the site's version. Only after a change it reads the open pages, the same list as the sitemaps
  (`open-pages.ts`), and sends the difference. What was told is kept in `Kv`.
- At most once in 30 minutes. After an error again after an hour, or later when the search engine asks for it (at most a day).
- Bing first, then the shared address, then Seznam: one of them is enough, as they tell each other. The shared address alone often
  answers "too many requests" to a host that many sites share.
- It runs only when nothing else happened in the run, and ends it, so a run stays under 50 queries (ADR 0085).
- The key is made from the site's secret and its address. There is nothing to set up or store. It is shown only at `/<key>.txt`.
- Only addresses of public pages are sent. A site on a developer's computer and the sample site send nothing.

## Consequences

- The first message has all open pages, a later one only what changed.
- A search engine that took the message still decides by itself when to look and what to show.
- A new server secret makes a new key; the next message uses it.
- The size budget of `core` grows by 2.5 KB and the one of `server` by 1 KB.
