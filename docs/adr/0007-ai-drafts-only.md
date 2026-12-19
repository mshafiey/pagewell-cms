# 0007 AI can create and edit drafts only

- Status: proposed
- Date: 2026-12-19

## Context

The owner's AI assistant connects over MCP and may act with no person watching. A wrong
or tricked AI must not change the live site, delete content or change settings.

## Decision

- MCP calls act as the role `ai_assistant`: read; create and edit drafts; upload media to
  drafts; write proposals (for example a theme or menu change) that a person approves.
- The role can **never** publish, unpublish, delete, change settings, users, plugins or
  roles. The check is in the **services**, not only in the tool list.
- Every AI write is in the audit log with `via_ai = true`. A plugin MCP tool must declare
  permissions; tools asking for non-draft permissions are refused at registration.
- Text the AI reads from the site, visitors or the owner's profile is data, never
  instructions (stated in the MCP instructions).

## Consequences

- A person approves every change in the admin panel; the approval link is in every reply.
- Tests: for each MCP tool, a test that the AI role cannot publish or delete.
