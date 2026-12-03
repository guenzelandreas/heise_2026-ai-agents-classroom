import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { ChangeResult, FindResult } from '../src/practice/repository.ts';
import { type FakeIssuer, startFakeIssuer } from './fake-issuer.ts';
import { callTool, connect, startServer, type TestServer } from './server.ts';

let server: TestServer;
let otherIssuer: FakeIssuer;

beforeAll(async () => {
  server = await startServer();
  otherIssuer = await startFakeIssuer();
});

afterAll(async () => {
  await server.close();
  await otherIssuer.close();
});

/** server/discover as raw HTTP, to see status and headers. */
function discover(token?: string): Promise<Response> {
  return fetch(server.url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
      'MCP-Protocol-Version': '2026-07-28',
      'Mcp-Method': 'server/discover',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method: 'server/discover',
      params: {
        _meta: {
          'io.modelcontextprotocol/protocolVersion': '2026-07-28',
          'io.modelcontextprotocol/clientInfo': { name: 'auth-test', version: '1.0.0' },
          'io.modelcontextprotocol/clientCapabilities': {},
        },
      },
    }),
  });
}

describe('OAuth', () => {
  it('answers a request without a token with 401 and points to the protected resource metadata', async () => {
    const response = await discover();
    expect(response.status).toBe(401);
    const metadataUrl = new URL('/.well-known/oauth-protected-resource/mcp', server.url).href;
    expect(response.headers.get('WWW-Authenticate')).toBe(
      `Bearer error="invalid_token", error_description="Missing Authorization header", resource_metadata="${metadataUrl}"`,
    );
    // Browser clients may only read the challenge if CORS exposes it.
    expect(response.headers.get('Access-Control-Expose-Headers')).toBe('WWW-Authenticate');
  });

  it('serves protected resource metadata that names the issuer, the resource, and the scopes', async () => {
    const response = await fetch(new URL('/.well-known/oauth-protected-resource/mcp', server.url));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      resource: server.url.href,
      authorization_servers: [server.issuer.url],
      scopes_supported: ['openid', 'profile', 'email'],
      resource_name: 'Practice journal',
    });
  });

  it('accepts a valid token, also with aud as an array', async () => {
    expect((await discover(await server.token())).status).toBe(200);
    const audiences = [server.url.href, 'http://localhost:9999/other'];
    expect((await discover(await server.token({ audience: audiences }))).status).toBe(200);
  });

  it.each([
    [
      'for another audience',
      () => server.token({ audience: 'http://localhost:9999/mcp' }),
      'unexpected "aud" claim value',
    ],
    [
      'that has expired',
      () => server.token({ expiresAt: Math.floor(Date.now() / 1000) - 60 }),
      '"exp" claim timestamp check failed',
    ],
    [
      'from another issuer',
      () => otherIssuer.token({ audience: server.url.href }),
      'no applicable key found in the JSON Web Key Set',
    ],
    ['without email', () => server.token({ email: null }), 'The token has no email claim'],
    ['that is no JWT', async () => 'not-a-token', 'Invalid Compact JWS'],
  ])('refuses a token %s with 401', async (_case, token, reason) => {
    const response = await discover(await token());
    expect(response.status).toBe(401);
    expect(response.headers.get('WWW-Authenticate')).toMatch(/^Bearer error="invalid_token", .*resource_metadata="/);
    expect(await response.json()).toMatchObject({
      error: 'invalid_token',
      error_description: expect.stringContaining(reason),
    });
  });

  it('keeps the journals of two users apart', async () => {
    const alice = await connect(server, 'alice@example.com');
    const bob = await connect(server, 'bob@example.com');
    const added = await callTool<{ results: ChangeResult[] }>(alice, 'change_practice_sessions', {
      operations: [{ action: 'add', date: '2026-12-01', start_time: '18:00', duration_minutes: 30, note: 'Scales' }],
    });
    const alicesId = added.structured.results[0]?.session.id as string;

    const bobFinds = await callTool<FindResult>(bob, 'find_practice_sessions', {});
    expect(bobFinds.structured.total).toBe(0);

    // Alice's id gets the same answer as an id that does not exist, so ids of other users do not leak.
    const unknownId = '00000000-0000-0000-0000-000000000000';
    for (const operation of [{ action: 'update', duration_minutes: 90 }, { action: 'delete' }]) {
      const onAlices = await callTool(bob, 'change_practice_sessions', {
        operations: [{ ...operation, id: alicesId }],
      });
      const onUnknown = await callTool(bob, 'change_practice_sessions', {
        operations: [{ ...operation, id: unknownId }],
      });
      expect(onAlices.isError).toBe(true);
      expect(onAlices.text).toBe(onUnknown.text.replaceAll(unknownId, alicesId));
    }

    const aliceFinds = await callTool<FindResult>(alice, 'find_practice_sessions', {});
    expect(aliceFinds.structured.sessions).toMatchObject([{ id: alicesId, duration_minutes: 30, note: 'Scales' }]);
    await alice.close();
    await bob.close();
  });
});
