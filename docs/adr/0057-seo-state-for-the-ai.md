# 0057 The SEO state is visible to the owner's AI

- Status: proposed
- Date: 2026-12-21

## Context

The "get found" score, the AI access switches and the ownership codes were only on an admin route. Every
feature must be visible to the AI (AGENTS.md), and the owner asks their AI "how do people find my site?".
The codes are the owner's account links; AI access is a setting the AI must never change (ADR 0007).

## Options

1. A guide only: the AI cannot see the state, so it guesses.
2. Read-only state and an audit through MCP, with fixes as drafts or proposals.
3. Also let the AI change AI access or the codes: breaks "AI writes drafts only".

## Decision

Option 2.

- `get_site_info` part `seo` (also an MCP resource): score, level, tip counts, `aiAccess`, and which
  ownership codes are set (`{ google, bing }` as yes/no, never the codes).
- `check_seo` (read only): the same plus the gaps (`nothing_published`, `ai_search_off`,
  `no_ownership_code`, `missing_description`, `long_without_summary`, `photo_without_alt`), each with a
  count, up to 10 live items (type, id, language, title) and `fix`: what the AI may do. Content fixes go
  through the existing draft and proposal tools; settings are the owner's.
- Core: `getSeoOverview` and `checkSeoGaps`, published rows only, a few small read queries per call
  (never on a visitor request).
- The `seo-review` guide explains the whole-site check and what engines really read.

## Consequences

- The AI can answer "how do people find us" with facts and offer drafts for each gap.
- Plugin pages are not in the audit yet: they join with the always-on SEO contract (plan step 4).
