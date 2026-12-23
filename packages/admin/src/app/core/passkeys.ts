import type { Api } from "./api";

/** What the server sends to start with a passkey, and what goes back: the browser's own JSON shapes. */
type Challenge<Options> = { challengeId: string; options: Options };
export type NewPasskeyChallenge = Challenge<PublicKeyCredentialCreationOptionsJSON>;
type PasskeyChallenge = Challenge<PublicKeyCredentialRequestOptionsJSON>;

/** Whether this browser can make and use passkeys in the way this admin asks for them. */
export const passkeysWork = (): boolean =>
  typeof PublicKeyCredential === "function" && "parseCreationOptionsFromJSON" in PublicKeyCredential;

const answer = (credential: Credential | null) => {
  if (!(credential instanceof PublicKeyCredential)) throw new Error("No passkey");
  return credential.toJSON();
};

/** The browser asks for a finger, a face or a security key and makes a passkey. Throws when the person says no. */
export const makePasskey = async ({ options }: NewPasskeyChallenge) =>
  answer(
    await navigator.credentials.create({
      publicKey: PublicKeyCredential.parseCreationOptionsFromJSON(options),
    }),
  );

/** The proof of a passkey for the second step of a sign-in, which the ticket stands for. */
export async function askPasskey(api: Api, ticket: string | null) {
  const { challengeId, options } = await api.post<PasskeyChallenge>("auth/passkey/login/options", { ticket });
  const publicKey = PublicKeyCredential.parseRequestOptionsFromJSON(options);
  return { challengeId, response: answer(await navigator.credentials.get({ publicKey })) };
}
