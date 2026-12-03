import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { createApp } from './app.ts';
import { openDatabase } from './practice/database.ts';

let server: Server;
let baseUrl: string;

beforeAll(async () => {
  server = createApp({ db: openDatabase(':memory:') }).listen(0, '127.0.0.1'); // port 0: the OS picks a free port
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(() => {
  server.close();
});

it('GET /health answers ok', async () => {
  const response = await fetch(`${baseUrl}/health`);
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ status: 'ok' });
});
