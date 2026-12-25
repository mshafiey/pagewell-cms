import { z } from "zod";
import { DateTimeSchema, IdSchema, requiredText } from "./common.js";

export const RoleSchema = z.enum(["owner", "admin", "editor", "author", "ai_assistant"]);
export type Role = z.infer<typeof RoleSchema>;

/** `resource:action`, e.g. `posts:publish`. Plugins add their own. */
export const PermissionSchema = z
  .string()
  .max(64)
  .regex(/^[a-z][a-z0-9_]*:[a-z][a-z0-9_]*$/, "Invalid permission");
export type Permission = z.infer<typeof PermissionSchema>;

/** Sample authors of the sandbox use this domain; no real account may (ending the sandbox deletes them). */
export const SAMPLE_AUTHOR_DOMAIN = "@sample-author.invalid";

export const EmailSchema = z
  .email()
  .max(254)
  .toLowerCase()
  .refine((e) => !e.endsWith(SAMPLE_AUTHOR_DOMAIN), "This email domain is reserved");

/**
 * The sign-in name: 3 to 32 lowercase letters, digits, `.`, `_` or `-`, starting with a letter or
 * digit. It has no `@`, so it never looks like an email. Every user has one; an email is optional.
 */
export const UsernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, "Use at least 3 characters")
  .max(32, "Use at most 32 characters")
  .regex(/^[a-z0-9][a-z0-9._-]*$/, "Use letters, digits, dots, dashes or underscores");
export type Username = z.infer<typeof UsernameSchema>;

/** What a person types to sign in: their username or, if they have one, their email. */
export const LoginNameSchema = z.union([UsernameSchema, EmailSchema]);

export const UserStatusSchema = z.enum(["active", "disabled"]);
export type UserStatus = z.infer<typeof UserStatusSchema>;

/** The name on bylines and in the admin: one value for every language. Text only, so no `<` or `>`. */
export const DisplayNameSchema = requiredText(80).refine((s) => !/[<>]/.test(s), "Use plain text, no < or >");

export const UserSchema = z.object({
  id: IdSchema,
  username: UsernameSchema,
  /** Optional: many owners have no email. Needed only for email links. */
  email: EmailSchema.nullable(),
  displayName: DisplayNameSchema,
  role: RoleSchema,
  status: UserStatusSchema,
  createdAt: DateTimeSchema,
  lastLoginAt: DateTimeSchema.nullable(),
});
export type User = z.infer<typeof UserSchema>;

// Who may grant which role (never at or above your own, never your own role) is a service rule in core.
export const CreateUserInputSchema = UserSchema.pick({
  username: true,
  displayName: true,
  role: true,
}).extend({
  email: EmailSchema.optional(),
});
export type CreateUserInput = z.infer<typeof CreateUserInputSchema>;

export const UpdateUserInputSchema = UserSchema.pick({
  displayName: true,
  role: true,
  status: true,
}).partial();
export type UpdateUserInput = z.infer<typeof UpdateUserInputSchema>;

/** Only the name: `.strict()` refuses a request that also carries a role, email or password. */
export const ChangeDisplayNameInputSchema = z.object({ displayName: DisplayNameSchema }).strict();
export type ChangeDisplayNameInput = z.infer<typeof ChangeDisplayNameInputSchema>;

export const ChangeUserRoleInputSchema = z.object({ role: RoleSchema });
export type ChangeUserRoleInput = z.infer<typeof ChangeUserRoleInputSchema>;
