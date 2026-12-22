import type { Locale, Message, MessageListQuery, MessageStatus, NewMessageCounts } from "@pagewell/schemas";
import type { Actor } from "../../actor.js";
import { runGuarded } from "../../db/db.js";
import type { Deps } from "../../deps.js";
import { AppError } from "../../errors.js";
import { requirePermission } from "../../permissions/permissions.js";
import { insertAuditRow } from "../audit/audit.repo.js";
import { auditRow } from "../audit/audit.service.js";
import {
  countNewMessageRows,
  deleteMessageStatement,
  findMessageKind,
  listMessageRows,
  type MessageRow,
  messageExists,
  setMessageStatusStatement,
} from "./forms.repo.js";

// The admin messages screen: contact messages and newsletter sign-ups. `messages:manage` is
// never AI-safe (visitor personal data), so the AI cannot read or change them.

const toMessage = (r: MessageRow): Message => ({
  id: r.id,
  kind: r.kind,
  name: r.name,
  email: r.email,
  message: r.message,
  locale: r.locale as Locale,
  status: r.status,
  createdAt: r.createdAt,
});

/** Newest first, at most `MESSAGE_LIST_MAX`. One query. */
export async function listMessages(
  deps: Pick<Deps, "db">,
  actor: Actor,
  query: MessageListQuery,
): Promise<Message[]> {
  requirePermission(actor, "messages:manage");
  return (await listMessageRows(deps.db, query)).map(toMessage);
}

export async function countNewMessages(deps: Pick<Deps, "db">, actor: Actor): Promise<NewMessageCounts> {
  requirePermission(actor, "messages:manage");
  return countNewMessageRows(deps.db);
}

/** Mark done, or move back to new. The change and its audit row (without the visitor's words) in one batch. */
export async function updateMessageStatus(
  deps: Pick<Deps, "db" | "ids" | "clock">,
  actor: Actor,
  id: string,
  status: MessageStatus,
): Promise<void> {
  requirePermission(actor, "messages:manage");
  const audit = auditRow(deps, actor, {
    action: "message.status",
    targetType: "message",
    targetId: id,
    meta: { status },
  });
  const done = await runGuarded(deps.db, [
    messageExists(deps.db, id),
    setMessageStatusStatement(deps.db, id, status),
    insertAuditRow(deps.db, audit),
  ]);
  if (!done) throw new AppError("not_found", "Message not found");
}

/** Deletes one message for good. The audit keeps only its kind, never the address or the text. */
export async function deleteMessage(
  deps: Pick<Deps, "db" | "ids" | "clock">,
  actor: Actor,
  id: string,
): Promise<void> {
  requirePermission(actor, "messages:manage");
  const kind = await findMessageKind(deps.db, id);
  const audit = auditRow(deps, actor, {
    action: "message.delete",
    targetType: "message",
    targetId: id,
    meta: { kind },
  });
  const done =
    kind !== undefined &&
    (await runGuarded(deps.db, [
      messageExists(deps.db, id),
      deleteMessageStatement(deps.db, id),
      insertAuditRow(deps.db, audit),
    ]));
  if (!done) throw new AppError("not_found", "Message not found");
}
