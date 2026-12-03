/** Who issues the tokens this server accepts, and which audience they must name. */
export interface AuthConfig {
  /** The authorization server (Keycloak realm), exactly as in the tokens' `iss` claim. */
  issuer: string;
  /** The public URL of the MCP endpoint: this server's resource identifier and the tokens' expected `aud`. */
  resource: URL;
}

/** The auth configuration from OIDC_ISSUER and MCP_RESOURCE_URL, with the local Keycloak from compose.yaml as default. */
export function authConfigFromEnv(): AuthConfig {
  return {
    // Without a trailing slash, as in the tokens' iss claim.
    issuer: (process.env.OIDC_ISSUER ?? 'http://localhost:8080/realms/practice').replace(/\/$/, ''),
    resource: new URL(process.env.MCP_RESOURCE_URL ?? 'http://localhost:3000/mcp'),
  };
}
