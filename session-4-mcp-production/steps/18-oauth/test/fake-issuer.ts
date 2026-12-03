// Plays Keycloak for the tests: a key pair made here, its public key served as JWKS, and access
// tokens signed with the private key. No Keycloak, no network.
import { once } from 'node:events';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { exportJWK, generateKeyPair, SignJWT } from 'jose';

export interface TokenOptions {
  /** The user id; null leaves the claim out. */
  email?: string | null;
  audience: string | string[];
  /** Seconds since the epoch, or a jose time span such as '1h' or '-1m'. Default: 1 hour from now. */
  expiresAt?: number | string;
}

export interface FakeIssuer {
  /** The issuer (iss), like http://localhost:8080/realms/practice. */
  url: string;
  token(options: TokenOptions): Promise<string>;
  close(): Promise<void>;
}

export async function startFakeIssuer(): Promise<FakeIssuer> {
  const { publicKey, privateKey } = await generateKeyPair('RS256');
  const kid = crypto.randomUUID();
  const jwks = { keys: [{ ...(await exportJWK(publicKey)), kid, alg: 'RS256', use: 'sig' }] };

  // The server under test fetches the keys from Keycloak's path for a realm.
  const http = createServer((request, response) => {
    if (request.url !== '/realms/test/protocol/openid-connect/certs') {
      response.writeHead(404).end();
      return;
    }
    response.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(jwks));
  });
  http.listen(0, '127.0.0.1');
  await once(http, 'listening');
  const url = `http://127.0.0.1:${(http.address() as AddressInfo).port}/realms/test`;

  return {
    url,
    // The claims a token of the practice-chat client carries after a user's login.
    token: ({ email = 'alice@example.com', audience, expiresAt = '1h' }) =>
      new SignJWT({ azp: 'practice-chat', scope: 'openid profile email', ...(email === null ? {} : { email }) })
        .setProtectedHeader({ alg: 'RS256', kid })
        .setIssuer(url)
        .setAudience(audience)
        .setIssuedAt()
        .setExpirationTime(expiresAt)
        .sign(privateKey),
    close: () => new Promise((resolve) => http.close(() => resolve())),
  };
}
