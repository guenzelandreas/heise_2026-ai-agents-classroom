import type { AuthInfo } from '@modelcontextprotocol/server';

/**
 * The user id behind a request: the `email` claim of the verified token. It is stable across
 * Keycloak restarts, unlike `sub`, which a fresh realm import generates anew.
 * Throws if there is no verified token, so a tool can never fall back to some default user.
 */
export function userFrom(authInfo: AuthInfo | undefined): string {
  const email = authInfo?.extra?.email;
  if (typeof email !== 'string' || email === '') {
    throw new Error('No authenticated user: is the bearer middleware in front of /mcp?');
  }
  return email;
}
