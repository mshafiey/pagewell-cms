/** Whether the role manages the site's settings and people: hides links and buttons only, the server checks every call. */
export const mayManageSettings = (role: string | undefined): boolean => role === "owner" || role === "admin";

/** Whether the role may change menus, categories, tags and redirects: hides screens only, the server checks every call. */
export const mayOrganise = (role: string | undefined): boolean => mayPublish(role);

/** Whether the role may put posts live or change live ones: hides buttons only, the server checks every call. */
export const mayPublish = (role: string | undefined): boolean => role === "editor" || mayManageSettings(role);

/** Whether the role may read what visitors sent: the people who publish. Hides the link only. */
export const mayReadMessages = mayPublish;
