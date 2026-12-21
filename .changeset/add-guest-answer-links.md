---
"@pagewell/schemas": minor
"@pagewell/core": minor
"@pagewell/server": minor
"@pagewell/mcp": minor
"@pagewell/knowledge": minor
"@pagewell/admin": minor
---

Add guest answer links (ADR 0061): a guest preview link made with `asksAnswer: true` lets a person without an account approve the draft or ask for changes, once, with an optional plain-text note. Core adds `answerPreviewLink`, `openAnswerLink`, `listGuestAnswers`, the `preview_link:answered` hook and migration `0005_guest_answers`; the server serves `/preview/answer/<token>` and `GET /api/admin/preview-links/answers`; MCP adds the read-only `list_guest_answers`; the admin offers "Ask for an answer" and lists the answers.
