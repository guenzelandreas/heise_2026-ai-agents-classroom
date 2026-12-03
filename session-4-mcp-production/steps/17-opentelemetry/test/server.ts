// Starts the real server for the integration tests and connects to it like any MCP client.
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { createApp } from '../src/app.ts';
import { openDatabase } from '../src/practice/database.ts';

export interface TestServer {
  url: URL;
  /** Extra arguments for MCPJam CLI commands against this server. */
  cliArgs: string[];
  /** A fetch for other MCP clients, such as the one of the eval. */
  fetch(url: string | URL, init?: RequestInit): Promise<Response>;
  close(): Promise<void>;
}

/** The Express app on a free port, with an empty in-memory database. */
export async function startServer(): Promise<TestServer> {
  const db = openDatabase(':memory:');
  const server = createApp({ db }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const { port } = server.address() as AddressInfo;
  const url = new URL(`http://127.0.0.1:${port}/mcp`);
  return {
    url,
    cliArgs: ['--url', url.href],
    fetch,
    close: () =>
      new Promise((resolve) => {
        server.close(() => {
          db.close();
          resolve();
        });
        server.closeAllConnections();
      }),
  };
}

/** A client over Streamable HTTP. It must pin 2026-07-28, the only protocol version the server speaks. */
export async function connect(server: TestServer): Promise<Client> {
  const client = new Client(
    { name: 'integration-test', version: '1.0.0' },
    { versionNegotiation: { mode: { pin: '2026-07-28' } } },
  );
  await client.connect(new StreamableHTTPClientTransport(server.url));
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
