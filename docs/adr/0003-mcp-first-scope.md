# 0003 MCP-first CMS core: scope

- Status: proposed
- Date: 2026-12-19

## Context

The core's main user is a small-business owner who works with an AI assistant. The AI
should write content; a person should stay in control. Many CMSs add AI later as a plugin.

## Decision

- The MCP server is a first-class surface, equal to the admin panel. Every content job an
  owner does (pages, posts, menu, media, profile, theme proposals) has an MCP tool.
- MCP texts (instructions, guides) live in `@pagewell/knowledge`; tools and the stateless
  JSON-RPC handler live in `@pagewell/mcp`, independent of HTTP framework and platform.
- In scope for core: content, live public renderer, admin panel with template designer,
  MCP (drafts only, ADR 0007), plugin system, platform adapters, project generator.
- Out of scope: business-type features (they live in business repos as plugins), the
  operator's tools, payment and shipping, any GitHub dependency at runtime.

## Consequences

- New features are designed "tool first": schema → service → MCP tool → admin screen.
- MCP spec changes must be followed; supported protocol versions are listed in one place.
