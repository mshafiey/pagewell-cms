import type { OAuthClientRegistration } from "@pagewell/schemas";
import { sha256Hex } from "../auth/crypto.js";
import { readBlob, signBlob } from "../auth/signed-blob.js";

// Stateless client registration: the client id IS the registration, signed by us. Registration
// is open to the internet, so it must not read or write any storage: a flood would use up a small
// host's daily quotas for the whole site. A row in `oauth_clients` appears only when a signed-in
// person approves the client.

const PURPOSE = "oauth-client-v1";

export type OAuthClient = { name: string; redirectUris: string[]; issuedAt: string };

export async function registerClient(secret: string, input: OAuthClientRegistration, now: string) {
  const client: OAuthClient = {
    name: input.client_name ?? "Unnamed app",
    redirectUris: input.redirect_uris,
    issuedAt: now,
  };
  return { ...client, clientId: await signBlob(secret, PURPOSE, client) };
}

/** Short stable key for a client id: the `oauth_clients` row id, and what codes and tokens are bound to. */
export const clientRowId = (clientId: string) => sha256Hex(clientId);

/** The registration behind a client id we issued, or null. */
export async function readClient(secret: string, clientId: string) {
  const client = await readBlob<OAuthClient>(secret, PURPOSE, clientId);
  return client && { ...client, rowId: await clientRowId(clientId) };
}
