// The admin origin is the issuer and the host of the one resource, `<origin>/mcp`.

export const mcpResourceUrl = (origin: string) => `${origin}/mcp`;

/** A client may name the MCP endpoint or the whole origin (it hosts nothing else for tokens). */
export function isMcpResource(origin: string, resource: string | undefined): boolean {
  if (resource === undefined) return true;
  const given = resource.replace(/\/$/, "");
  return given === mcpResourceUrl(origin) || given === origin;
}
