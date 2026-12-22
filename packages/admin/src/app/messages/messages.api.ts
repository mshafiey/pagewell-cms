import type { Message, MessageKind, MessageStatus, NewMessageCounts } from "@pagewell/schemas";
import type { Api } from "../core/api";

const path = (id: string) => `messages/${encodeURIComponent(id)}`;

/** `MESSAGE_LIST_MAX` as a plain number: importing it would put every schema into the admin's files. */
export const LIST_MAX = 200;

/** The newest messages of a kind, at most `LIST_MAX`. */
export const listMessages = async (api: Api, kind: MessageKind, status: MessageStatus): Promise<Message[]> =>
  (await api.get<{ items: Message[] }>(`messages?kind=${kind}&status=${status}`)).items;

export const countNewMessages = (api: Api) => api.get<NewMessageCounts>("messages/counts");

export const setMessageStatus = (api: Api, id: string, status: MessageStatus) =>
  api.put<void>(path(id), { status });

export const deleteMessage = (api: Api, id: string) => api.delete<void>(path(id));
