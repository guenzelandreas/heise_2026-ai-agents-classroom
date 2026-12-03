import { beforeEach, describe, expect, it } from 'vitest';
import { type Database, openDatabase } from './database.ts';
import { type ChangeOperation, changeSessions, findSessions, summarizeSessions } from './repository.ts';
import { ValidationError } from './session.ts';

const USER = 'alice@example.com';
let db: Database;

beforeEach(() => {
  db = openDatabase(':memory:');
});

function add(date: string, start_time: string, extra: Partial<ChangeOperation> = {}): ChangeOperation {
  return { action: 'add', date, start_time, duration_minutes: 30, ...extra } as ChangeOperation;
}

function problemsOf(operations: ChangeOperation[]): string[] {
  try {
    changeSessions(db, USER, operations);
  } catch (error) {
    if (error instanceof ValidationError) return error.problems;
    throw error;
  }
  throw new Error('Expected a ValidationError');
}

const all = (user = USER) =>
  findSessions(db, user, { filters: [], sort_by: 'start', sort_direction: 'ascending', limit: 100 });

describe('changeSessions', () => {
  it('adds, updates, and deletes in one call and returns the resulting sessions', () => {
    const [first, second] = changeSessions(db, USER, [add('2026-12-01', '18:00'), add('2026-12-02', '07:30')]);
    const results = changeSessions(db, USER, [
      { action: 'update', id: first?.session.id ?? '', fun_stars: 5, note: 'Long tones' },
      { action: 'delete', id: second?.session.id ?? '' },
    ]);
    expect(results.map((r) => r.status)).toEqual(['updated', 'deleted']);
    expect(all().sessions).toEqual([
      {
        id: first?.session.id,
        date: '2026-12-01',
        start_time: '18:00',
        duration_minutes: 30,
        performance_stars: null,
        fun_stars: 5,
        note: 'Long tones',
      },
    ]);
  });

  it('clears an optional field with null', () => {
    const [added] = changeSessions(db, USER, [add('2026-12-01', '18:00', { note: 'x', fun_stars: 3 })]);
    const [updated] = changeSessions(db, USER, [{ action: 'update', id: added?.session.id ?? '', note: null }]);
    expect(updated?.session).toMatchObject({ note: null, fun_stars: 3 });
  });

  it('saves nothing if one operation fails, and reports every failing operation', () => {
    const problems = problemsOf([
      add('2026-12-01', '18:00'),
      { action: 'update', id: 'no-such-id', fun_stars: 4 },
      add('2026-02-30', '18:00'),
    ]);
    expect(problems).toEqual([
      'operations[1] (update): No practice session with id "no-such-id". Call find_practice_sessions to get valid ids.',
      'operations[2] (add): date "2026-02-30" is not a calendar date. Use YYYY-MM-DD, for example 2026-12-03.',
    ]);
    expect(all().total).toBe(0);
  });

  it('treats a repeated add as unchanged and a different add at the same time as a conflict', () => {
    const [added] = changeSessions(db, USER, [add('2026-12-01', '18:00')]);
    const [repeated] = changeSessions(db, USER, [add('2026-12-01', '18:00')]);
    expect(repeated).toMatchObject({ status: 'unchanged', session: { id: added?.session.id } });

    expect(problemsOf([add('2026-12-01', '18:00', { duration_minutes: 60 })])).toEqual([
      `operations[0] (add): A session on 2026-12-01 at 18:00 already exists (id ${added?.session.id}). ` +
        'To change it, use action "update" with this id; for another session that day, use another start_time.',
    ]);
    expect(all().total).toBe(1);
  });

  it('rejects two adds at the same time and two operations on the same id within one call', () => {
    const [added] = changeSessions(db, USER, [add('2026-12-01', '18:00')]);
    const id = added?.session.id ?? '';
    expect(
      problemsOf([
        add('2026-12-05', '09:00'),
        add('2026-12-05', '09:00'),
        { action: 'delete', id },
        { action: 'update', id, fun_stars: 1 },
      ]),
    ).toEqual([
      'operations[1] (add): operations[0] already adds a session on 2026-12-05 at 09:00. Remove one of the two operations or change its start_time.',
      `operations[3] (update): id ${id} already appears in operations[2]. Each session may appear in only one update or delete per call; merge the changes into one operation.`,
    ]);
    expect(all().total).toBe(1);
  });

  it('moves a session into a slot that an earlier operation freed', () => {
    const [a, b] = changeSessions(db, USER, [add('2026-12-01', '18:00'), add('2026-12-01', '19:00')]);
    changeSessions(db, USER, [
      { action: 'delete', id: a?.session.id ?? '' },
      { action: 'update', id: b?.session.id ?? '', start_time: '18:00' },
    ]);
    expect(all().sessions.map((s) => s.start_time)).toEqual(['18:00']);
  });

  it('only sees the sessions of the given user', () => {
    const [added] = changeSessions(db, USER, [add('2026-12-01', '18:00')]);
    expect(() => changeSessions(db, 'bob@example.com', [{ action: 'delete', id: added?.session.id ?? '' }])).toThrow(
      /No practice session with id/,
    );
    expect(all('bob@example.com').total).toBe(0);
  });
});

describe('findSessions', () => {
  it('pages through all matches with next_cursor', () => {
    changeSessions(
      db,
      USER,
      Array.from({ length: 5 }, (_, day) => add(`2026-12-0${day + 1}`, '18:00')),
    );
    const request = { filters: [], sort_by: 'start', sort_direction: 'descending', limit: 2 } as const;
    const first = findSessions(db, USER, request);
    expect(first.sessions.map((s) => s.date)).toEqual(['2026-12-05', '2026-12-04']);
    expect(first.total).toBe(5);
    const second = findSessions(db, USER, { ...request, cursor: first.next_cursor ?? '' });
    const third = findSessions(db, USER, { ...request, cursor: second.next_cursor ?? '' });
    expect(third.sessions.map((s) => s.date)).toEqual(['2026-12-01']);
    expect(third.next_cursor).toBeNull();
  });
});

describe('findSessions with contains', () => {
  it('ignores case, also for letters such as Ü', () => {
    changeSessions(db, USER, [
      add('2026-12-01', '18:00', { note: 'Übung in G-Dur' }),
      add('2026-12-02', '18:00', { note: 'Tonleitern' }),
      add('2026-12-03', '18:00'),
    ]);
    const notesContaining = (value: string) =>
      findSessions(db, USER, {
        filters: [{ field: 'note', operator: 'contains', value }],
        sort_by: 'start',
        sort_direction: 'ascending',
        limit: 10,
      }).sessions.map((s) => s.note);
    expect(notesContaining('übung')).toEqual(['Übung in G-Dur']);
    expect(notesContaining('G-DUR')).toEqual(['Übung in G-Dur']);
    expect(notesContaining('ÜBUNG IN')).toEqual(['Übung in G-Dur']);
  });
});

describe('summarizeSessions', () => {
  it('groups by calendar month and averages only rated sessions', () => {
    changeSessions(db, USER, [
      add('2026-11-30', '18:00', { duration_minutes: 60, fun_stars: 4 }),
      add('2026-12-01', '18:00', { duration_minutes: 30, fun_stars: 2 }),
      add('2026-12-02', '18:00', { duration_minutes: 45 }),
    ]);
    expect(summarizeSessions(db, USER, { filters: [], group_by: ['month'] })).toEqual({
      rows: [
        {
          month: '2026-11',
          session_count: 1,
          total_minutes: 60,
          average_minutes: 60,
          average_performance_stars: null,
          average_fun_stars: 4,
        },
        {
          month: '2026-12',
          session_count: 2,
          total_minutes: 75,
          average_minutes: 37.5,
          average_performance_stars: null,
          average_fun_stars: 2,
        },
      ],
      total_groups: 2,
      truncated: false,
    });
  });

  it('gives every group field one complete value and sorts weekdays from Monday', () => {
    changeSessions(db, USER, [
      add('2026-12-06', '19:30'), // Sunday
      add('2026-12-01', '07:15', { performance_stars: 4 }), // Tuesday
      add('2026-11-30', '18:00'), // Monday
    ]);
    const rows = summarizeSessions(db, USER, { filters: [], group_by: ['weekday', 'year', 'day', 'hour_of_day'] }).rows;
    expect(rows.map(({ weekday, year, day, hour_of_day }) => ({ weekday, year, day, hour_of_day }))).toEqual([
      { weekday: 'monday', year: 2026, day: '2026-11-30', hour_of_day: 18 },
      { weekday: 'tuesday', year: 2026, day: '2026-12-01', hour_of_day: 7 },
      { weekday: 'sunday', year: 2026, day: '2026-12-06', hour_of_day: 19 },
    ]);
    expect(summarizeSessions(db, USER, { filters: [], group_by: ['performance_stars'] }).rows).toMatchObject([
      { performance_stars: 4, session_count: 1 },
      { performance_stars: null, session_count: 2 },
    ]);
  });

  it('cuts the result at 100 groups and says so', () => {
    const days = Array.from({ length: 101 }, (_, i) => new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10));
    for (let i = 0; i < days.length; i += 50) {
      changeSessions(
        db,
        USER,
        days.slice(i, i + 50).map((day) => add(day, '18:00')),
      );
    }
    const result = summarizeSessions(db, USER, { filters: [], group_by: ['day'] });
    expect(result.rows).toHaveLength(100);
    expect(result.total_groups).toBe(101);
    expect(result.truncated).toBe(true);
  });

  it('returns one row with zero sessions when nothing matches', () => {
    expect(summarizeSessions(db, USER, { filters: [], group_by: [] }).rows).toEqual([
      {
        session_count: 0,
        total_minutes: 0,
        average_minutes: null,
        average_performance_stars: null,
        average_fun_stars: null,
      },
    ]);
  });
});
