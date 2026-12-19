/**
 * Errors for the machine-facing OAuth endpoints. MCP clients expect the RFC shapes
 * (`{ error, error_description }`, `WWW-Authenticate`), not our `{ error: { code } }` body.
 */
export type OAuthErrorCode = "invalid_grant" | "invalid_target" | "invalid_token" | "insufficient_scope";

export class OAuthError extends Error {
  override readonly name = "OAuthError";

  constructor(
    readonly code: OAuthErrorCode,
    description: string,
  ) {
    super(description);
  }
}
