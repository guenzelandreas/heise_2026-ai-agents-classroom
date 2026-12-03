import type { Client } from '@modelcontextprotocol/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { ChangeResult, FindResult, SummaryResult } from '../src/practice/repository.ts';
import { callTool, connect, startServer, type TestServer } from './server.ts';

let server: TestServer;
let client: Client;

// Every scenario gets its own server and an empty journal.
beforeEach(async () => {
  server = await startServer();
  client = await connect(server);
});

afterEach(async () => {
  await client.close();
  await server.close();
});

const change = (operations: object[]) =>
  callTool<{ results: ChangeResult[] }>(client, 'change_practice_sessions', { operations });
const find = (args: object) => callTool<FindResult>(client, 'find_practice_sessions', { ...args });
const summarize = (args: object) => callTool<SummaryResult>(client, 'summarize_practice_sessions', { ...args });

describe('practice journal over MCP', () => {
  it('logs sessions, finds them page by page, and summarizes them', async () => {
    const logged = await change([
      { action: 'add', date: '2026-11-30', start_time: '18:00', duration_minutes: 60, fun_stars: 4 },
      { action: 'add', date: '2026-12-01', start_time: '07:30', duration_minutes: 20, note: 'Scales' },
      { action: 'add', date: '2026-12-02', start_time: '19:15', duration_minutes: 45, performance_stars: 3 },
    ]);
    expect(logged.isError).toBe(false);
    expect(logged.text).toContain('Saved. 3 added');

    const december = [{ field: 'date', operator: 'greater_or_equal', value: '2026-12-01' }];
    const first = await find({ filters: december, limit: 1 });
    expect(first.structured.total).toBe(2);
    expect(first.structured.sessions.map((s) => s.date)).toEqual(['2026-12-02']);
    expect(first.text).toContain('More on the next page');

    const second = await find({ filters: december, limit: 1, cursor: first.structured.next_cursor });
    expect(second.structured.sessions.map((s) => s.date)).toEqual(['2026-12-01']);
    expect(second.structured.next_cursor).toBeNull();

    const perMonth = await summarize({ group_by: ['month'] });
    expect(perMonth.text).toContain('2 groups by month');
    expect(perMonth.structured.rows).toMatchObject([
      { month: '2026-11', session_count: 1, total_minutes: 60 },
      { month: '2026-12', session_count: 2, total_minutes: 65 },
    ]);
  });

  it('rejects a batch with one bad operation as a whole and says how to fix it', async () => {
    await change([{ action: 'add', date: '2026-12-01', start_time: '18:00', duration_minutes: 30 }]);

    const batch = await change([
      { action: 'add', date: '2026-12-02', start_time: '18:00', duration_minutes: 45 },
      { action: 'add', date: '2026-12-01', start_time: '18:00', duration_minutes: 60 },
    ]);
    expect(batch.isError).toBe(true);
    expect(batch.text).toContain('Nothing was saved');
    expect(batch.text).toContain('operations[1] (add)');
    expect(batch.text).toContain('already exists');
    expect(batch.text).toContain('use action "update"');
    expect(batch.text).not.toContain('operations[0]');

    // The valid first operation was not saved either.
    const all = await find({});
    expect(all.structured.sessions).toMatchObject([{ date: '2026-12-01', duration_minutes: 30 }]);
  });

  it('updates and deletes by id, and a repeated add changes nothing', async () => {
    const scales = { action: 'add', date: '2026-12-01', start_time: '07:30', duration_minutes: 20, note: 'Scales' };
    const added = await change([
      scales,
      { action: 'add', date: '2026-12-02', start_time: '18:00', duration_minutes: 45 },
    ]);
    const [scalesId, eveningId] = added.structured.results.map((result) => result.session.id);

    const repeated = await change([scales]);
    expect(repeated.text).toContain('1 unchanged');
    expect(repeated.structured.results).toMatchObject([{ status: 'unchanged', session: { id: scalesId } }]);

    const changed = await change([
      { action: 'update', id: scalesId, duration_minutes: 30, note: null },
      { action: 'delete', id: eveningId },
    ]);
    expect(changed.text).toContain('1 updated, 1 deleted');
    expect(changed.structured.results.map((result) => result.status)).toEqual(['updated', 'deleted']);

    const all = await find({});
    expect(all.structured.sessions).toEqual([
      {
        id: scalesId,
        date: '2026-12-01',
        start_time: '07:30',
        duration_minutes: 30,
        performance_stars: null,
        fun_stars: null,
        note: null,
      },
    ]);
  });
});
