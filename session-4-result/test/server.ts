// Starts the real server for the integration tests and connects to it like any MCP client.
import { once } from 'node:events';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { createApp } from '../src/app.ts';
import { openDatabase } from '../src/practice/database.ts';
import { type FakeIssuer, startFakeIssuer, type TokenOptions } from './fake-issuer.ts';

export interface TestServer {
  url: URL;
  issuer: FakeIssuer;
  /** An access token for this server, for alice unless the options say otherwise. */
  token(options?: Partial<TokenOptions>): Promise<string>;
  /** Extra arguments for MCPJam CLI commands against this server, with an access token for alice. */
  cliArgs: string[];
  /** A fetch for other MCP clients, such as the one of the eval, that sends an access token for alice. */
  fetch(url: string | URL, init?: RequestInit): Promise<Response>;
  close(): Promise<void>;
}

/** The Express app on a free port, with an empty in-memory database, accepting tokens of a fake issuer. */
export async function startServer(): Promise<TestServer> {
  const issuer = await startFakeIssuer();
  const db = openDatabase(':memory:');
  // Listen first: the URL with its port is the resource that tokens must name as audience.
  const http = createServer();
  http.listen(0, '127.0.0.1');
  await once(http, 'listening');
  const url = new URL(`http://127.0.0.1:${(http.address() as AddressInfo).port}/mcp`);
  http.on('request', createApp({ db }, { issuer: issuer.url, resource: url }));

  const token = (options: Partial<TokenOptions> = {}) => issuer.token({ audience: url.href, ...options });
  const aliceToken = await token();
  return {
    url,
    issuer,
    token,
    cliArgs: ['--url', url.href, '--access-token', aliceToken],
    fetch: (input, init) => {
      const headers = new Headers(init?.headers);
      headers.set('Authorization', `Bearer ${aliceToken}`);
      return fetch(input, { ...init, headers });
    },
    close: () =>
      new Promise((resolve) => {
        http.close(() => {
          db.close();
          issuer.close().then(resolve);
        });
        http.closeAllConnections();
      }),
  };
}

/**
 * A client over Streamable HTTP that sends a token for the given user. It must pin 2026-07-28, the
 * only protocol version the server speaks.
 */
export async function connect(server: TestServer, email = 'alice@example.com'): Promise<Client> {
  const token = await server.token({ email });
  const client = new Client(
    { name: 'integration-test', version: '1.0.0' },
    { versionNegotiation: { mode: { pin: '2026-07-28' } } },
  );
  await client.connect(new StreamableHTTPClientTransport(server.url, { authProvider: { token: async () => token } }));
  return client;
}

export interface ToolResult<T> {
  isError: boolean;
  /** All text content, which is what the model reads. */
  text: string;
  structured: T;
}

/** Calls a tool; T is the type of its structured content. */
export async function callTool<T>(client: Client, name: string, args: Record<string, unknown>): Promise<ToolResult<T>> {
  const result = await client.callTool({ name, arguments: args });
  const text = (result.content as { type: string; text?: string }[]).map((part) => part.text ?? '').join('\n');
  return { isError: result.isError ?? false, text, structured: result.structuredContent as T };
}
