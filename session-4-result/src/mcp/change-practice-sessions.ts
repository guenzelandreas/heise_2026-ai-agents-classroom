import type { McpServer } from '@modelcontextprotocol/server';
import * as z from 'zod/v4';
import type { Database } from '../practice/database.ts';
import { type ChangeResult, changeSessions } from '../practice/repository.ts';
import { runTool } from './run-tool.ts';
import {
  date,
  durationMinutes,
  formatSession,
  funStars,
  note,
  performanceStars,
  practiceSession,
  sessionId,
  startTime,
  TIME_NOTE,
  toolResult,
} from './schemas.ts';

const MAX_OPERATIONS = 50;

const inputSchema = z.strictObject({
  operations: z
    .array(
      z.discriminatedUnion('action', [
        z.strictObject({
          action: z.literal('add'),
          date,
          start_time: startTime,
          duration_minutes: durationMinutes,
          performance_stars: performanceStars.optional(),
          fun_stars: funStars.optional(),
          note: note.optional(),
        }),
        z.strictObject({
          action: z.literal('update'),
          id: sessionId,
          date: date.optional(),
          start_time: startTime.optional(),
          duration_minutes: durationMinutes.optional(),
          performance_stars: performanceStars.nullable().optional().describe('null removes the rating.'),
          fun_stars: funStars.nullable().optional().describe('null removes the rating.'),
          note: note.nullable().optional().describe('null removes the note.'),
        }),
        z.strictObject({
          action: z.literal('delete'),
          id: sessionId,
        }),
      ]),
    )
    .min(1)
    .max(MAX_OPERATIONS)
    .describe(`1 to ${MAX_OPERATIONS} operations, applied in this order.`),
});

const outputSchema = z.object({
  results: z
    .array(
      z.object({
        action: z.enum(['add', 'update', 'delete']),
        status: z
          .enum(['added', 'updated', 'deleted', 'unchanged'])
          .describe('unchanged: the session already had these values.'),
        session: practiceSession.describe('The session after the change; for delete, the deleted session.'),
      }),
    )
    .describe('One result per operation, in the same order.'),
});

const description = `Adds, updates, and deletes sessions in the user's practice journal (one session = one time the musician practiced).
Put all changes the user asked for into one call. The operations run in the given order in one transaction: either all are saved or none. If the call fails, the error lists each failing operation by its index with how to fix it; fix those and send all operations again.
- add: date, start_time, duration_minutes; performance_stars, fun_stars, and note are optional. Adding a session that already exists with exactly these values changes nothing, so a retry is safe. A different session at the same date and start_time is an error: update that one instead.
- update: the id and only the fields to change; null removes a rating or the note.
- delete: the id.
Get ids from find_practice_sessions. Each id may appear in only one operation per call.
${TIME_NOTE}
Returns every session after the change, with its id.`;

function formatResults(results: ChangeResult[]): string {
  const count = (status: ChangeResult['status']) => results.filter((result) => result.status === status).length;
  const summary = `Saved. ${count('added')} added, ${count('updated')} updated, ${count('deleted')} deleted, ${count('unchanged')} unchanged.`;
  const lines = results.map(
    (result, index) => `operations[${index}] ${result.status}: ${formatSession(result.session)}`,
  );
  return [summary, ...lines].join('\n');
}

export function registerChangePracticeSessions(server: McpServer, db: Database): void {
  server.registerTool(
    'change_practice_sessions',
    {
      title: 'Change practice sessions',
      description,
      inputSchema,
      outputSchema,
      annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
    },
    (args, ctx) =>
      runTool('change_practice_sessions', ctx, (userId) => {
        const results = changeSessions(db, userId, args.operations);
        return toolResult(formatResults(results), { results });
      }),
  );
}
