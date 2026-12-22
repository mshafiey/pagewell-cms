import { z } from "zod";
import { LocaleSchema } from "./common.js";

// Visitor messages: the contact form and newsletter sign-ups, kept in `form_messages`.

/** `POST /api/public/newsletter`: one address. `website` is the hidden trap field. */
export const NewsletterSubmitSchema = z.object({
  email: z.string().trim().toLowerCase().max(254).email(),
  locale: LocaleSchema,
  captchaToken: z.string().min(1).max(2048),
  website: z.string().max(200).optional(),
});
export type NewsletterSubmit = z.infer<typeof NewsletterSubmitSchema>;

export const MessageKindSchema = z.enum(["contact", "newsletter"]);
export const MessageStatusSchema = z.enum(["new", "done"]);
export type MessageKind = z.infer<typeof MessageKindSchema>;
export type MessageStatus = z.infer<typeof MessageStatusSchema>;

/** One message in the admin "Messages" screen. A newsletter sign-up has an empty name and message. */
export const MessageSchema = z.object({
  id: z.string(),
  kind: MessageKindSchema,
  name: z.string(),
  email: z.string(),
  message: z.string(),
  locale: LocaleSchema,
  status: MessageStatusSchema,
  createdAt: z.string(),
});
export type Message = z.infer<typeof MessageSchema>;

/** Filters of the list: kind, new or done, and words found in the name, address or message. */
export const MessageListQuerySchema = z.object({
  kind: MessageKindSchema.default("contact"),
  status: MessageStatusSchema.optional(),
  q: z.string().trim().max(100).optional(),
});
export type MessageListQuery = z.infer<typeof MessageListQuerySchema>;

/** New messages per kind, for the count in the menu. */
export type NewMessageCounts = Record<MessageKind, number>;

export const MessageUpdateSchema = z.object({ status: MessageStatusSchema });

/** Most rows one list answer holds (newest first). */
export const MESSAGE_LIST_MAX = 200;
