import { describe, expect, it } from "vitest";
import {
  OAuthAuthorizeRequestSchema,
  OAuthClientRegistrationSchema,
  OAuthTokenRequestSchema,
  RedirectUriSchema,
} from "./oauth.js";

const ID = `eyJuYW1lIjoiQXNzaXN0YW50In0.${"a".repeat(64)}`;
const CHALLENGE = "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM";

describe("oauth schemas", () => {
  it("allows https and loopback http redirect URIs only", () => {
    for (const ok of [
      "https://assistant.example/api/mcp/auth_callback",
      "http://localhost:3334/cb",
      "http://127.0.0.1/cb",
    ]) {
      expect(RedirectUriSchema.safeParse(ok).success).toBe(true);
    }
    const bad = [
      "http://example.com/cb",
      "http://localhost.evil.example/cb",
      "javascript:alert(1)",
      "myapp://cb",
      "https://user:pw@example.com/cb",
      "https://evil.example\\@good.example/cb",
      "http://[::2]/cb",
      "https://example.com/cb#x",
      "https://example.com/بازگشت",
      "https://example.com/c b",
      "/cb",
      "",
    ];
    for (const uri of bad) expect(RedirectUriSchema.safeParse(uri).success).toBe(false);
  });

  it("registration: 1 to 3 redirect URIs, name optional (Persian allowed), extra metadata dropped", () => {
    const parsed = OAuthClientRegistrationSchema.parse({
      client_name: " دستیار ",
      redirect_uris: ["https://a.example/cb"],
      token_endpoint_auth_method: "client_secret_post",
    });
    expect(parsed).toEqual({ client_name: "دستیار", redirect_uris: ["https://a.example/cb"] });
    expect(OAuthClientRegistrationSchema.safeParse({ redirect_uris: [] }).success).toBe(false);
    const four = Array.from({ length: 4 }, (_, i) => `https://a.example/${i}`);
    expect(OAuthClientRegistrationSchema.safeParse({ redirect_uris: four }).success).toBe(false);
    const long = `https://a.example/${"p".repeat(300)}`;
    expect(OAuthClientRegistrationSchema.safeParse({ redirect_uris: [long] }).success).toBe(false);
  });

  it("authorization request: code flow with an S256 challenge only", () => {
    const request = {
      response_type: "code",
      client_id: ID,
      redirect_uri: "https://a.example/cb",
      code_challenge: CHALLENGE,
      code_challenge_method: "S256",
    };
    expect(OAuthAuthorizeRequestSchema.safeParse(request).success).toBe(true);
    const bad = [
      { response_type: "token" },
      { code_challenge_method: "plain" },
      { code_challenge: undefined },
      { code_challenge: "short" },
      { client_id: "nope" },
      { client_id: "01JC8X2ZQ3V5W7Y9A1B3C5D7E9" },
    ];
    for (const over of bad) {
      expect(OAuthAuthorizeRequestSchema.safeParse({ ...request, ...over }).success).toBe(false);
    }
  });

  it("token request: only the two grant types, verifier 43 to 128 safe chars", () => {
    const code = {
      grant_type: "authorization_code",
      code: CHALLENGE,
      client_id: ID,
      redirect_uri: "https://a.example/cb",
      code_verifier: "a".repeat(43),
    };
    expect(OAuthTokenRequestSchema.safeParse(code).success).toBe(true);
    expect(OAuthTokenRequestSchema.safeParse({ ...code, code_verifier: "a".repeat(42) }).success).toBe(false);
    expect(OAuthTokenRequestSchema.safeParse({ ...code, code_verifier: "a b".repeat(20) }).success).toBe(
      false,
    );
    expect(OAuthTokenRequestSchema.safeParse({ ...code, grant_type: "client_credentials" }).success).toBe(
      false,
    );
    const refresh = { grant_type: "refresh_token", refresh_token: CHALLENGE, client_id: ID };
    expect(OAuthTokenRequestSchema.safeParse(refresh).success).toBe(true);
  });
});
