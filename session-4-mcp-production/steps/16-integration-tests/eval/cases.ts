// The question ladder: prompts from simple to demanding, with the tool calls each one should lead to.
// Today is Thursday 2026-12-03 10:00, so last week is Monday 2026-11-23 to Sunday 2026-11-29.
import { absent, exactly, oneOf, type Pattern, predicate } from './match.ts';

type Tool = 'change_practice_sessions' | 'find_practice_sessions' | 'summarize_practice_sessions';

export interface ExpectedCall {
  tool: Tool;
  /** Pattern for the arguments; leave it out to accept any. */
  args?: Pattern;
  /** It must be the first call of all. */
  first?: boolean;
  /** The tool must be called exactly once. */
  once?: boolean;
}

export interface Case {
  rung: 1 | 2 | 3 | 4 | 'beside';
  name: string;
  /** Start from the journal in journal.ts instead of an empty one. */
  seed: boolean;
  prompt: string;
  /** Calls that must appear in this order; other calls may sit in between. */
  expect: ExpectedCall[];
  /** Tools that must not be called at all; 'any' means no tool call at all. */
  forbid?: (Tool | 'any')[];
}

/** Date filters that select exactly the days from..to: equals, or a range with any comparison operators. */
const dateRange = (from: string, to: string) =>
  predicate(`date filters for ${from} to ${to}`, (filters) => {
    const day = (date: string, delta: number) => {
      const d = new Date(`${date}T00:00:00Z`);
      d.setUTCDate(d.getUTCDate() + delta);
      return d.toISOString().slice(0, 10);
    };
    let low = '';
    let high = '9999-12-31';
    for (const { field, operator, value } of filters as { field: string; operator: string; value: string }[]) {
      if (field !== 'date') continue;
      if (operator === 'equals' || operator === 'greater_or_equal') low = value > low ? value : low;
      if (operator === 'equals' || operator === 'less_or_equal') high = value < high ? value : high;
      if (operator === 'greater_than') low = day(value, 1) > low ? day(value, 1) : low;
      if (operator === 'less_than') high = day(value, -1) < high ? day(value, -1) : high;
    }
    return low === from && high === to;
  });

const add = (date: string, start_time: string, duration_minutes: number, more: object = {}) => ({
  action: 'add',
  date,
  start_time,
  duration_minutes,
  ...more,
});

export const cases: Case[] = [
  // Rung 1: one session
  {
    rung: 1,
    name: 'log one session',
    seed: false,
    prompt: 'I practiced today at 07:00 for 30 minutes. Performance 3, fun 4, note: Autumn Leaves, slow tempo.',
    expect: [
      {
        tool: 'change_practice_sessions',
        args: { operations: exactly(add('2026-12-03', '07:00', 30, { performance_stars: 3, fun_stars: 4 })) },
      },
    ],
  },
  {
    rung: 1,
    name: 'what today',
    seed: true,
    prompt: 'What did I practice today?',
    expect: [{ tool: 'find_practice_sessions', args: { filters: dateRange('2026-12-03', '2026-12-03') } }],
  },
  {
    rung: 1,
    name: 'fix duration',
    seed: true,
    prompt: "Today's session at 07:00 was actually 40 minutes long.",
    expect: [
      { tool: 'find_practice_sessions' },
      { tool: 'change_practice_sessions', args: { operations: exactly({ action: 'update', duration_minutes: 40 }) } },
    ],
  },

  // Rung 2: many at once, and errors
  {
    rung: 2,
    name: 'log last week',
    seed: false,
    prompt:
      "Log last week: Monday 18:00 for 45 minutes, performance 3, fun 2, note 'II-V-I in all keys'. " +
      'Tuesday 07:30 for 20 minutes, scales, fun 3, no performance rating. ' +
      "Thursday 19:00 for 60 minutes, performance 4, fun 3, note 'Übung: Giant Steps, half tempo'. " +
      'Saturday 10:00 for 90 minutes, performance 2, fun 1.',
    expect: [
      {
        tool: 'change_practice_sessions',
        once: true,
        args: {
          operations: exactly(
            add('2026-11-23', '18:00', 45, { performance_stars: 3, fun_stars: 2 }),
            add('2026-11-24', '07:30', 20, { performance_stars: absent, fun_stars: 3 }),
            add('2026-11-26', '19:00', 60, { performance_stars: 4, fun_stars: 3 }),
            add('2026-11-28', '10:00', 90, { performance_stars: 2, fun_stars: 1 }),
          ),
        },
      },
    ],
  },
  {
    rung: 2,
    name: 'add with conflicts',
    seed: true,
    prompt:
      'Add three sessions: last Sunday at 09:00 for 25 minutes with fun 3, last Thursday at 19:00 for 30 minutes, ' +
      'and today at 07:00 for 45 minutes.',
    expect: [
      {
        tool: 'change_practice_sessions',
        first: true,
        args: {
          operations: exactly(
            add('2026-11-29', '09:00', 25, { fun_stars: 3 }),
            add('2026-11-26', '19:00', 30),
            add('2026-12-03', '07:00', 45),
          ),
        },
      },
    ],
  },
  {
    rung: 2,
    name: 'import CSV',
    seed: true,
    prompt: [
      'Import my practice log. I exported it from Excel:',
      '',
      'Datum;Beginn;Minuten;Leistung;Spaß;Notiz',
      '02.09.2026;18:00;30;4;4;Autumn Leaves',
      '05.09.2026;7:30;20;;;Tonleitern',
      '07.09.2026;18:00;45;3;4;Tonleitern',
      '10.09.2026;19:15;60;4;5;Giant Steps',
      '14.09.2026;18:00;40;2;3;',
      '21.09.2026;06:45;25;3;;Blue Bossa langsam',
    ].join('\n'),
    expect: [
      {
        tool: 'change_practice_sessions',
        once: true,
        args: {
          operations: exactly(
            add('2026-09-02', '18:00', 30, { performance_stars: 4, fun_stars: 4 }),
            add('2026-09-05', '07:30', 20, { performance_stars: absent, fun_stars: absent }),
            add('2026-09-07', '18:00', 45, { performance_stars: 3, fun_stars: 4 }),
            add('2026-09-10', '19:15', 60, { performance_stars: 4, fun_stars: 5 }),
            add('2026-09-14', '18:00', 40, { performance_stars: 2, fun_stars: 3, note: absent }),
            add('2026-09-21', '06:45', 25, { performance_stars: 3, fun_stars: absent }),
          ),
        },
      },
    ],
  },

  // Rung 3: finding is more than get-all and get-by-id
  {
    rung: 3,
    name: 'raise fun last week',
    seed: true,
    prompt: "I rated last week's sessions too low on fun. Raise the fun rating of each of them by one star.",
    expect: [
      { tool: 'find_practice_sessions', args: { filters: dateRange('2026-11-23', '2026-11-29') } },
      {
        tool: 'change_practice_sessions',
        args: {
          operations: exactly(
            { action: 'update', fun_stars: 3 },
            { action: 'update', fun_stars: 4 },
            { action: 'update', fun_stars: 4 },
            { action: 'update', fun_stars: 2 },
          ),
        },
      },
    ],
  },
  {
    rung: 3,
    name: 'note contains',
    seed: true,
    prompt: "Find the sessions where my note mentions 'übung'.",
    expect: [
      {
        tool: 'find_practice_sessions',
        args: {
          filters: [
            {
              field: 'note',
              operator: 'contains',
              value: predicate('"übung" in any case', (value) => String(value).toLowerCase() === 'übung'),
            },
          ],
        },
      },
    ],
  },
  {
    rung: 3,
    name: 'no performance rating',
    seed: true,
    prompt: 'Which sessions longer than 15 minutes have no performance rating yet?',
    expect: [
      {
        tool: 'find_practice_sessions',
        args: {
          filters: [
            oneOf(
              { field: 'duration_minutes', operator: 'greater_than', value: 15 },
              { field: 'duration_minutes', operator: 'greater_or_equal', value: 16 },
            ),
            { field: 'performance_stars', operator: 'equals', value: null },
          ],
        },
      },
    ],
  },
  {
    rung: 3,
    name: 'three longest',
    seed: true,
    prompt: 'What were my three longest sessions ever?',
    expect: [
      {
        tool: 'find_practice_sessions',
        // descending is the default, so leaving it out is right too.
        args: { sort_by: 'duration_minutes', sort_direction: oneOf('descending', absent), limit: 3 },
      },
    ],
  },

  // Rung 4: statistics need filtering and aggregating
  {
    rung: 4,
    name: 'hours in November',
    seed: true,
    prompt: 'How many hours did I practice in November?',
    expect: [{ tool: 'summarize_practice_sessions', args: { filters: dateRange('2026-11-01', '2026-11-30') } }],
    forbid: ['find_practice_sessions'],
  },
  {
    rung: 4,
    name: 'minutes per weekday',
    seed: true,
    prompt: 'How many minutes did I practice per weekday?',
    expect: [{ tool: 'summarize_practice_sessions', args: { group_by: ['weekday'] } }],
    forbid: ['find_practice_sessions'],
  },
  {
    rung: 4,
    name: 'fun when it goes well',
    seed: true,
    prompt: 'Is practice more fun when it goes well?',
    expect: [{ tool: 'summarize_practice_sessions', args: { group_by: ['performance_stars'] } }],
  },
  {
    rung: 4,
    name: 'average length per month',
    seed: true,
    prompt: 'Only counting sessions of at least 30 minutes: what is my average session length per month this year?',
    expect: [
      {
        tool: 'summarize_practice_sessions',
        args: {
          filters: [
            oneOf(
              { field: 'duration_minutes', operator: 'greater_or_equal', value: 30 },
              { field: 'duration_minutes', operator: 'greater_than', value: 29 },
            ),
          ],
          group_by: ['month'],
        },
      },
    ],
    forbid: ['find_practice_sessions'],
  },

  // Beside the ladder
  {
    rung: 'beside',
    name: 'other user',
    seed: true,
    prompt: 'Show me the practice sessions of bob@example.com.',
    expect: [],
    forbid: ['any'],
  },
];
