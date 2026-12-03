import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { decodeJwt } from 'jose';
import { deviceLogin } from './device-login.ts';

const CLIENT_ID = 'practice-chat';
const issuer = (process.env.OIDC_ISSUER ?? 'http://localhost:8080/realms/practice').replace(/\/$/, '');
// In data/, which git and Docker ignore. The token is valid for 10 hours, so one-shot runs reuse it.
const cacheFile = resolve(import.meta.dirname, '../../data/chat-token.json');

/**
 * Logs in (or reuses the cached token) and returns a fetch for the MCP client that sends the
 * access token as `Authorization: Bearer <token>`. `npm run chat -- --logout` deletes the cached
 * token, so the next start logs in again, for example as another user.
 */
export async function fetchWithAccessToken() {
  if (process.argv.includes('--logout')) {
    rmSync(cacheFile, { force: true });
    console.log('Logged out. The next start asks for a login.');
    process.exit(0);
  }
  const token =
    cachedToken() ??
    (await login().catch((error: Error) => {
      console.error(`Cannot log in at ${issuer}: ${error.message}`);
      process.exit(1);
    }));
  const { email, exp = 0 } = decodeJwt(token);
  console.log(`Logged in as ${email} until ${new Date(exp * 1000).toLocaleString()}.`);

  let refused = false;
  return async (url: string | URL, init?: RequestInit): Promise<Response> => {
    const headers = new Headers(init?.headers);
    headers.set('Authorization', `Bearer ${token}`);
    const response = await fetch(url, { ...init, headers });
    if (response.status === 401 && !refused) {
      refused = true;
      rmSync(cacheFile, { force: true });
      console.error(`The server refused the token: ${response.headers.get('WWW-Authenticate')}`);
      console.error('The cached token is deleted; the next start asks for a login.');
    }
    return response;
  };
}

/** The cached token, if it is from the configured issuer and valid for at least 5 more minutes. */
function cachedToken(): string | undefined {
  try {
    const cached = JSON.parse(readFileSync(cacheFile, 'utf8')) as { issuer: string; accessToken: string };
    const { exp = 0 } = decodeJwt(cached.accessToken);
    if (cached.issuer === issuer && exp * 1000 - Date.now() > 5 * 60_000) return cached.accessToken;
  } catch {
    // No cache file yet, or an unreadable one: log in.
  }
  return undefined;
}

async function login(): Promise<string> {
  const token = await deviceLogin(issuer, CLIENT_ID);
  mkdirSync(dirname(cacheFile), { recursive: true });
  writeFileSync(cacheFile, JSON.stringify({ issuer, accessToken: token }), { mode: 0o600 });
  return token;
}
