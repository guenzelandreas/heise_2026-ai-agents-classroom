import type { McpServer } from '@modelcontextprotocol/server';
import * as z from 'zod/v4';
import type { Database } from '../practice/database.ts';
import { DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE, SORT_DIRECTIONS, SORT_FIELDS } from '../practice/query.ts';
import { type FindRequest, type FindResult, findSessions } from '../practice/repository.ts';
import { runTool } from './run-tool.ts';
import { filters, formatSession, practiceSession, TIME_NOTE, toolResult } from './schemas.ts';

const inputSchema = z.strictObject({
  filters,
  sort_by: z
    .enum(SORT_FIELDS)
    .default('start')
    .describe('start = date and start_time. Sessions without a rating come last. Default: start.'),
  sort_direction: z.enum(SORT_DIRECTIONS).default('descending').describe('Default: descending (newest first).'),
  limit: z
    .number()
    .int()
    .min(1)
    .max(MAX_PAGE_SIZE)
    .default(DEFAULT_PAGE_SIZE)
    .describe(`Sessions per page, default ${DEFAULT_PAGE_SIZE}, at most ${MAX_PAGE_SIZE}.`),
  cursor: z.string().optional().describe('next_cursor of the previous page. Leave it out for the first page.'),
});

const outputSchema = z.object({
  sessions: z.array(practiceSession),
  total: z.number().int().describe('Number of sessions that match the filters, on all pages.'),
  next_cursor: z.string().nullable().describe('Pass it as cursor to get the next page; null on the last page.'),
});

const description = `Finds sessions in the user's practice journal, one page at a time, newest first unless you sort otherwise.
Use it to show or discuss single sessions and to get the ids that change_practice_sessions needs. To count sessions or to add up or average minutes and stars, use summarize_practice_sessions instead of reading every page.
Returns the sessions of one page, the total number of matches, and next_cursor. For the next page, call again with the same filters and sorting and pass next_cursor as cursor.
${TIME_NOTE}`;

function formatPage(request: FindRequest, result: FindResult): string {
  if (result.total === 0) return 'No practice sessions match.';
  const order = `sorted by ${request.sort_by}, ${request.sort_direction}`;
  const header =
    result.next_cursor === null
      ? `${result.sessions.length} of ${result.total} matching sessions (${order}). This is the last page.`
      : `${result.sessions.length} of ${result.total} matching sessions (${order}). More on the next page: cursor "${result.next_cursor}".`;
  return [header, ...result.sessions.map((session) => `- ${formatSession(session)}`)].join('\n');
}

export function registerFindPracticeSessions(server: McpServer, db: Database): void {
  server.registerTool(
    'find_practice_sessions',
    {
      title: 'Find practice sessions',
      description,
      inputSchema,
      outputSchema,
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
    },
    (args, ctx) =>
      runTool('find_practice_sessions', ctx, (userId) => {
        const result = findSessions(db, userId, args);
        return toolResult(formatPage(args, result), { ...result });
      }),
  );
}
