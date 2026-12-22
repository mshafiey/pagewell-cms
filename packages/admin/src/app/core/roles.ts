/** Whether the role manages the site's settings: hides links and buttons only, the server checks every call. */
export const mayManageSettings = (role: string | undefined): boolean => role === "owner" || role === "admin";
