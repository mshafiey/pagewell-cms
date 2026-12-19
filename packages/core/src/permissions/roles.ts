import type { Permission, Role } from "@pagewell/schemas";

/** Core permissions as `resource:action`. Plugins add their own with `registerPermissions`. */
export const CORE_PERMISSIONS = [
  "posts:read",
  "posts:create",
  "posts:edit",
  "posts:edit_own",
  "posts:publish",
  "posts:delete",
  "pages:read",
  "pages:create",
  "pages:edit",
  "pages:publish",
  "pages:delete",
  "media:read",
  "media:create",
  "media:edit",
  "media:delete",
  "taxonomy:read",
  "taxonomy:create",
  "taxonomy:edit",
  "taxonomy:delete",
  "users:manage",
  "settings:manage",
  "plugins:manage",
  "audit:read",
  "messages:manage",
  "business:read",
  "business:edit_draft",
  "ai_notes:read",
  "ai_notes:create",
  "ai_notes:edit",
  "ai_notes:delete",
] as const satisfies readonly Permission[];

export type CorePermission = (typeof CORE_PERMISSIONS)[number];

const ALL_BUT_EDIT_OWN = CORE_PERMISSIONS.filter((p) => p !== "posts:edit_own");

const CONTENT: readonly CorePermission[] = [
  ...ALL_BUT_EDIT_OWN.filter((p) => /^(posts|pages|media|taxonomy|messages):/.test(p)),
  "business:read",
];

/**
 * The built-in roles. Each `rank` must match the role rows of the baseline migration (a test
 * checks it). `posts:edit` means any post and `posts:edit_own` only the user's own posts; the
 * roles above author hold only `posts:edit`, so post services check `posts:edit` OR
 * (`posts:edit_own` AND author), never `posts:edit_own` alone.
 * `ai_assistant` writes drafts only (ADR 0007): it never publishes, deletes or manages
 * settings, users or plugins. It reads the business profile, writes only its draft, and
 * marks AI notes done (the notes service allows no other edit).
 */
export const BUILTIN_ROLES: Record<Role, { rank: number; permissions: readonly CorePermission[] }> = {
  owner: { rank: 100, permissions: ALL_BUT_EDIT_OWN },
  admin: { rank: 80, permissions: ALL_BUT_EDIT_OWN },
  editor: { rank: 60, permissions: CONTENT },
  author: {
    rank: 40,
    permissions: [
      "posts:read",
      "posts:create",
      "posts:edit_own",
      "pages:read",
      "media:read",
      "media:create",
      "taxonomy:read",
      "business:read",
    ],
  },
  ai_assistant: {
    rank: 10,
    permissions: [
      "posts:read",
      "posts:create",
      "posts:edit",
      "posts:edit_own",
      "pages:read",
      "pages:create",
      "pages:edit",
      "media:read",
      "media:create",
      "taxonomy:read",
      "business:read",
      "business:edit_draft",
      "ai_notes:read",
      "ai_notes:edit",
    ],
  },
};

/** Higher means more power: nobody grants a role above their own. */
export const roleRank = (role: Role): number => BUILTIN_ROLES[role].rank;
