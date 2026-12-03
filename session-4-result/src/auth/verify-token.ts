import { type AuthInfo, OAuthError, OAuthErrorCode, type OAuthTokenVerifier } from '@modelcontextprotocol/server';
import { createRemoteJWKSet, errors, jwtVerify } from 'jose';
import type { AuthConfig } from './config.ts';

/**
 * Checks access tokens locally, without asking Keycloak: this server is an OAuth resource server.
 * - Signature (RS256 only): against the public keys the issuer publishes as JWKS. They are fetched
 *   on the first request and cached; an unknown key id makes jose fetch them again.
 * - `iss`: the configured issuer, never one named by the token itself.
 * - `aud`: must contain this server's URL (string or array), so a token issued for another app
 *   does not work here.
 * - `exp`: required and in the future.
 * - `email`: the user id. A token without it (for example from a client without a user) is refused.
 * Any failure becomes `invalid_token`, which the bearer middleware answers with 401 and a challenge.
 */
export function createTokenVerifier({ issuer, resource }: AuthConfig): OAuthTokenVerifier {
  // Keycloak's fixed path for a realm's keys.
  const jwks = createRemoteJWKSet(new URL(`${issuer}/protocol/openid-connect/certs`));

  return {
    async verifyAccessToken(token: string): Promise<AuthInfo> {
      const { payload } = await jwtVerify(token, jwks, {
        issuer,
        audience: resource.href,
        algorithms: ['RS256'],
        requiredClaims: ['exp'],
      }).catch((error: unknown) => {
        if (error instanceof errors.JOSEError) throw new OAuthError(OAuthErrorCode.InvalidToken, error.message);
        // Not the token's fault, for example the issuer is unreachable: the client gets 500.
        console.error(`Cannot check the token against ${issuer}:`, error);
        throw error;
      });
      if (typeof payload.email !== 'string' || payload.email === '') {
        throw new OAuthError(OAuthErrorCode.InvalidToken, 'The token has no email claim, but the email is the user id');
      }
      return {
        token,
        clientId: typeof payload.azp === 'string' ? payload.azp : '',
        scopes: typeof payload.scope === 'string' ? payload.scope.split(' ') : [],
        expiresAt: payload.exp,
        // jwtVerify has checked that aud contains this URL; the bearer middleware compares it once more.
        resource,
        extra: { email: payload.email },
      };
    },
  };
}
