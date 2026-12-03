import {
  getOAuthProtectedResourceMetadataUrl,
  mcpAuthMetadataRouter,
  requireBearerAuth,
} from '@modelcontextprotocol/express';
import type { OAuthMetadata } from '@modelcontextprotocol/server';
import type { AuthConfig } from './config.ts';
import { createTokenVerifier } from './verify-token.ts';

/**
 * OAuth discovery for MCP clients, mounted at the root of the app.
 * - `/.well-known/oauth-protected-resource/mcp` (RFC 9728): this resource, its authorization server
 *   (Keycloak), and the scopes to request. A client continues with Keycloak's own metadata.
 * - `/.well-known/oauth-authorization-server`: a copy of Keycloak's endpoints, only for older clients
 *   that look for it on the MCP server's origin.
 *
 * Keep `scopes_supported`: without it, MCPJam requests every scope Keycloak advertises and Keycloak
 * answers `invalid_scope`. The server needs no scope itself, only the `email` claim (scope `email`).
 */
export function protectedResourceMetadata({ issuer, resource }: AuthConfig) {
  return mcpAuthMetadataRouter({
    oauthMetadata: keycloakMetadata(issuer),
    resourceServerUrl: resource,
    scopesSupported: ['openid', 'profile', 'email'],
    resourceName: 'Practice journal',
  });
}

/**
 * Requires `Authorization: Bearer <token>` with a valid token for this resource. Without one, the
 * answer is 401 with `WWW-Authenticate: Bearer error="invalid_token", ..., resource_metadata="<URL>"`,
 * where an MCP client starts discovery. The verified token becomes `req.auth`, which tool handlers
 * read as `ctx.http.authInfo`.
 */
export function requireAccessToken(config: AuthConfig) {
  return requireBearerAuth({
    verifier: createTokenVerifier(config),
    expectedResource: config.resource,
    resourceMetadataUrl: getOAuthProtectedResourceMetadataUrl(config.resource),
  });
}

/** Keycloak's endpoints, built from the issuer instead of fetched, so the server starts even while Keycloak is down. */
function keycloakMetadata(issuer: string): OAuthMetadata {
  return {
    issuer,
    authorization_endpoint: `${issuer}/protocol/openid-connect/auth`,
    token_endpoint: `${issuer}/protocol/openid-connect/token`,
    response_types_supported: ['code'],
    grant_types_supported: ['authorization_code', 'urn:ietf:params:oauth:grant-type:device_code'],
    code_challenge_methods_supported: ['S256'],
  };
}
