import { execFile } from 'node:child_process';
import { createRequire } from 'node:module';
import { promisify } from 'node:util';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { startServer, type TestServer } from './server.ts';

// The locally installed CLI, started with node directly, so the test needs no network and works on Windows too.
const MCPJAM = createRequire(import.meta.url).resolve('@mcpjam/cli');

let server: TestServer;

beforeAll(async () => {
  server = await startServer();
});

afterAll(async () => {
  await server.close();
});

it('passes the MCPJam doctor with three tools', { timeout: 60_000 }, async () => {
  const args = [MCPJAM, '--no-telemetry', '--format', 'json', 'server', 'doctor', ...server.cliArgs];
  // The doctor exits with 1 if the server is not ready, but its report is still worth reading.
  const { stdout } = await promisify(execFile)(process.execPath, args).catch((error) => error);
  const report = JSON.parse(stdout);

  expect(report.status, JSON.stringify(report.checks, null, 2)).toBe('ready');
  expect(report.probe.protocolVersion).toBe('2026-07-28');
  expect(report.tools.map((tool: { name: string }) => tool.name).sort()).toEqual([
    'change_practice_sessions',
    'find_practice_sessions',
    'summarize_practice_sessions',
  ]);
});
