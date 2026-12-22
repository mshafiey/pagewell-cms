import type { OAuthGrantSummary } from "@pagewell/schemas";
import type { Api } from "../core/api";
import { makePasskey, type NewPasskeyChallenge } from "../core/passkeys";

export type Passkey = { id: string; name: string; createdAt: string; lastUsedAt: string | null };
export type OpenSession = {
  id: string;
  createdAt: string;
  lastSeenAt: string;
  userAgent: string | null;
  current: boolean;
};

/** What `GET auth/account` says about the signed-in person. */
export type Account = {
  username: string;
  email: string | null;
  displayName: string;
  passkeys: Passkey[];
  totpEnabled: boolean;
  hasPassword: boolean;
  recoveryCodesLeft: number;
  sessions: OpenSession[];
};

/** Shown once while the authenticator app is set up. */
export type AppSetup = { secret: string; otpauthUrl: string; backupCodes: string[] };

export const readAccount = (api: Api) => api.get<Account>("auth/account");
export const listAiApps = (api: Api) => api.get<OAuthGrantSummary[]>("oauth/grants");
export const disconnectAiApp = (api: Api, id: string) =>
  api.delete<void>(`oauth/grants/${encodeURIComponent(id)}`);

export const rename = (api: Api, userId: string, displayName: string) =>
  api.put<void>(`users/${encodeURIComponent(userId)}/name`, { displayName });
export const changePassword = (api: Api, currentPassword: string, newPassword: string) =>
  api.post<void>("auth/password/change", { currentPassword, newPassword });
export const newRecoveryCodes = async (api: Api) =>
  (await api.post<{ recoveryCodes: string[] }>("auth/recovery-codes")).recoveryCodes;

export const startApp = (api: Api) => api.post<AppSetup>("auth/totp/enroll");
export const confirmApp = (api: Api, code: string) => api.post<void>("auth/totp/confirm", { code });
export const removeApp = (api: Api, password: string) => api.post<void>("auth/totp/disable", proof(password));

export async function addPasskey(api: Api, name: string): Promise<void> {
  const challenge = await api.post<NewPasskeyChallenge>("auth/passkey/register/options");
  const response = await makePasskey(challenge);
  await api.post("auth/passkey/register/verify", { challengeId: challenge.challengeId, name, response });
}
export const removePasskey = (api: Api, id: string, password: string) =>
  api.post<void>("auth/passkey/remove", { id, ...proof(password) });

/** Ends every session of the person, this one too, and disconnects their AI apps. */
export const signOutEverywhere = (api: Api) => api.post<unknown>("auth/logout-all");

/** People who sign in only with a link have no password to send. */
const proof = (password: string) => (password ? { password } : {});

/** The server lets a person change how they sign in for 15 minutes after a sign-in. */
const RECENT_MS = 15 * 60 * 1000;

/** Whether to say "sign in again first". A hint by this computer's clock; the server decides. */
export function signedInLongAgo(sessions: readonly OpenSession[], now: number): boolean {
  const current = sessions.find((s) => s.current);
  return current !== undefined && now - Date.parse(current.createdAt) > RECENT_MS;
}

const BROWSERS: readonly [string, RegExp][] = [
  ["Edge", /\bEdg/],
  ["Opera", /\bOPR\//],
  ["Firefox", /\b(Firefox|FxiOS)\//],
  ["Chrome", /\b(Chrome|CriOS)\//],
  ["Safari", /\bSafari\//],
];
const SYSTEMS: readonly [string, RegExp][] = [
  ["Android", /\bAndroid\b/],
  ["iPhone or iPad", /\b(iPhone|iPad)\b/],
  ["Windows", /\bWindows\b/],
  ["Mac", /\bMacintosh\b/],
  ["Linux", /\bLinux\b/],
];

/** A session in words a person knows, like "Firefox on Windows". */
export function deviceName(userAgent: string | null): string {
  const find = (list: readonly [string, RegExp][]) =>
    list.find(([, mark]) => mark.test(userAgent ?? ""))?.[0];
  return [find(BROWSERS) ?? "A browser", find(SYSTEMS)].filter(Boolean).join(" on ");
}
