// Schemas and text formatting that all three tools share.
import type { CallToolResult } from '@modelcontextprotocol/server';
import * as z from 'zod/v4';
import { ALLOWED_OPERATORS, FILTER_FIELDS, MAX_FILTERS, OPERATORS } from '../practice/query.ts';
import {
  DATE_PATTERN,
  MAX_DURATION_MINUTES,
  MAX_NOTE_LENGTH,
  MAX_STARS,
  type PracticeSession,
  TIME_PATTERN,
} from '../practice/session.ts';

export const TIME_NOTE =
  'Dates and times are the local wall-clock time of the user, without a time zone. The server does not know the ' +
  'current date: work out dates such as "yesterday" or "last week" from the current date you know from the ' +
  'conversation, and ask the user if you do not know it.';

export const sessionId = z
  .string()
  .describe('Id of the practice session, as returned by find_practice_sessions or change_practice_sessions.');
export const date = z
  .string()
  .regex(DATE_PATTERN, 'Use the format YYYY-MM-DD, for example 2026-12-03')
  .describe('Day of the session, YYYY-MM-DD.');
export const startTime = z
  .string()
  .regex(TIME_PATTERN, 'Use the format HH:MM on a 24-hour clock, for example 18:30')
  .describe('Wall-clock time the session started, HH:MM on a 24-hour clock.');
export const durationMinutes = z
  .number()
  .int()
  .min(1)
  .max(MAX_DURATION_MINUTES)
  .describe('Length of the session in whole minutes.');
export const performanceStars = z
  .number()
  .int()
  .min(0)
  .max(MAX_STARS)
  .describe(`How well the practice went, 0 to ${MAX_STARS} stars.`);
export const funStars = z
  .number()
  .int()
  .min(0)
  .max(MAX_STARS)
  .describe(`How much fun the practice was, 0 to ${MAX_STARS} stars.`);
export const note = z
  .string()
  .min(1)
  .max(MAX_NOTE_LENGTH)
  .describe(`Free text, for example what was practiced, at most ${MAX_NOTE_LENGTH} characters.`);

export const practiceSession = z.object({
  id: z.string(),
  date: z.string().describe('YYYY-MM-DD'),
  start_time: z.string().describe('HH:MM'),
  duration_minutes: z.number().int(),
  performance_stars: z.number().int().nullable().describe('null = not rated'),
  fun_stars: z.number().int().nullable().describe('null = not rated'),
  note: z.string().nullable(),
});

export const filters = z
  .array(
    z.strictObject({
      field: z.enum(FILTER_FIELDS),
      operator: z.enum(OPERATORS),
      value: z
        .union([z.string(), z.number(), z.null()])
        .describe(
          'date as "YYYY-MM-DD", start_time as "HH:MM", note as text, the other fields as whole numbers. ' +
            'null with equals finds sessions without a rating or note, null with not_equals those with one; ' +
            'not_equals with a value also finds those without one.',
        ),
    }),
  )
  .max(MAX_FILTERS)
  .default([])
  .describe(
    'Conditions that must all hold. Leave it empty for all sessions. ' +
      `note allows ${ALLOWED_OPERATORS.note.join(', ')} (contains ignores case); all other fields allow ${ALLOWED_OPERATORS.date.join(', ')}. ` +
      'Example for December 2026: [{"field":"date","operator":"greater_or_equal","value":"2026-12-01"},' +
      '{"field":"date","operator":"less_or_equal","value":"2026-12-31"}].',
  );

/** For example "1 session" or "3 sessions". */
export const count = (n: number, noun: string) => `${n} ${noun}${n === 1 ? '' : 's'}`;

const stars = (value: number | null) => (value === null ? 'not rated' : `${value}/${MAX_STARS}`);

export function formatSession(session: PracticeSession): string {
  const parts = [
    `${session.date} ${session.start_time}`,
    `${session.duration_minutes} min`,
    `performance ${stars(session.performance_stars)}`,
    `fun ${stars(session.fun_stars)}`,
  ];
  if (session.note !== null) parts.push(`note ${JSON.stringify(session.note)}`);
  return `${parts.join(', ')} (id ${session.id})`;
}

/** Text for the model and the same data as structured content, which matches the tool's output schema. */
export function toolResult(text: string, structuredContent: Record<string, unknown>): CallToolResult {
  return { content: [{ type: 'text', text }], structuredContent };
}
