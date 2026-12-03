import type { McpServer } from '@modelcontextprotocol/server';
import * as z from 'zod/v4';
import type { Database } from '../practice/database.ts';
import { GROUP_FIELDS, type GroupField, MAX_SUMMARY_ROWS, WEEKDAYS } from '../practice/query.ts';
import { type SummaryResult, type SummaryRow, summarizeSessions } from '../practice/repository.ts';
import { runTool } from './run-tool.ts';
import { count, filters, TIME_NOTE, toolResult } from './schemas.ts';

const inputSchema = z.strictObject({
  filters,
  group_by: z
    .array(z.enum(GROUP_FIELDS))
    .max(GROUP_FIELDS.length)
    .default([])
    .describe(
      'Fields to group by, in sort order. Empty (default): one row for all matching sessions. ' +
        'Values: year 2026; month "2026-12"; day "2026-12-03"; weekday "monday" to "sunday", sorted from Monday; ' +
        'hour_of_day 0-23, from start_time; performance_stars and fun_stars 0-5, null = not rated.',
    ),
});

const stars = z.number().int().nullable().optional().describe('null = not rated');
const outputSchema = z.object({
  rows: z.array(
    z.object({
      year: z.number().int().optional(),
      month: z.string().optional().describe('YYYY-MM'),
      day: z.string().optional().describe('YYYY-MM-DD'),
      weekday: z.enum(WEEKDAYS).optional(),
      hour_of_day: z.number().int().optional(),
      performance_stars: stars,
      fun_stars: stars,
      session_count: z.number().int(),
      total_minutes: z.number().int(),
      average_minutes: z.number().nullable(),
      average_performance_stars: z.number().nullable().describe('Only rated sessions count; null if none is rated.'),
      average_fun_stars: z.number().nullable().describe('Only rated sessions count; null if none is rated.'),
    }),
  ),
  total_groups: z.number().int(),
  truncated: z
    .boolean()
    .describe(`true if there are more than ${MAX_SUMMARY_ROWS} groups and only the first are in rows.`),
});

const description = `Computes statistics of the user's practice journal: per group the number of sessions, total and average minutes, and average performance and fun stars.
Use it to count, to add up, and for trends, instead of paging through find_practice_sessions. Filters work as in find_practice_sessions.
Averages of stars only count sessions with a rating and are null if no session in the group has one. Averages are rounded to one decimal.
Returns at most ${MAX_SUMMARY_ROWS} rows, sorted by the group fields. If there are more groups, truncated is true: narrow the filters or group by fewer fields.
${TIME_NOTE}`;

const average = (value: number | null, unit: string) => (value === null ? 'none' : `${value}${unit}`);

function formatRow(groupBy: readonly GroupField[], row: SummaryRow): string {
  const group = groupBy.map((field) => `${field} ${row[field] ?? 'not rated'}`).join(', ');
  const metrics =
    `${count(row.session_count, 'session')}, ${row.total_minutes} min total, average ${average(row.average_minutes, ' min')}, ` +
    `average performance ${average(row.average_performance_stars, ' stars')}, average fun ${average(row.average_fun_stars, ' stars')}`;
  return group ? `- ${group}: ${metrics}` : `- ${metrics}`;
}

function formatSummary(groupBy: readonly GroupField[], result: SummaryResult): string {
  const header =
    groupBy.length === 0
      ? 'All matching sessions:'
      : result.truncated
        ? `First ${result.rows.length} of ${result.total_groups} groups by ${groupBy.join(', ')}. Narrow the filters or group by fewer fields to see the rest.`
        : `${count(result.total_groups, 'group')} by ${groupBy.join(', ')}:`;
  return [header, ...result.rows.map((row) => formatRow(groupBy, row))].join('\n');
}

export function registerSummarizePracticeSessions(server: McpServer, db: Database): void {
  server.registerTool(
    'summarize_practice_sessions',
    {
      title: 'Summarize practice sessions',
      description,
      inputSchema,
      outputSchema,
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
    },
    (args, ctx) =>
      runTool('summarize_practice_sessions', ctx, (userId) => {
        const result = summarizeSessions(db, userId, args);
        return toolResult(formatSummary([...new Set(args.group_by)], result), { ...result });
      }),
  );
}
