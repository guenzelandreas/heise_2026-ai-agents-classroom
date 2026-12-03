import { describe, expect, it } from 'vitest';
import { buildFindQueries, buildSummaryQuery, buildWhere, type Filter } from './query.ts';
import { ValidationError } from './session.ts';

function problemsOf(run: () => unknown): string[] {
  try {
    run();
  } catch (error) {
    if (error instanceof ValidationError) return error.problems;
    throw error;
  }
  throw new Error('Expected a ValidationError');
}

describe('buildWhere', () => {
  it('always restricts to the user', () => {
    expect(buildWhere('alice@example.com', [])).toEqual({ sql: 'WHERE user_id = ?', params: ['alice@example.com'] });
  });

  it('combines filters with AND and binds every value as a parameter', () => {
    const where = buildWhere('u', [
      { field: 'date', operator: 'greater_or_equal', value: '2026-12-01' },
      { field: 'duration_minutes', operator: 'less_than', value: 30 },
      { field: 'note', operator: 'contains', value: "Bach'; DROP TABLE practice_sessions; --" },
    ]);
    expect(where.sql).toBe(
      'WHERE user_id = ? AND date >= ? AND duration_minutes < ? AND instr(unicode_lower(note), unicode_lower(?)) > 0',
    );
    expect(where.params).toEqual(['u', '2026-12-01', 30, "Bach'; DROP TABLE practice_sessions; --"]);
  });

  it('uses IS and IS NOT, so null finds sessions with and without a value', () => {
    const where = buildWhere('u', [
      { field: 'fun_stars', operator: 'equals', value: null },
      { field: 'note', operator: 'not_equals', value: null },
      { field: 'performance_stars', operator: 'not_equals', value: 3 },
    ]);
    expect(where.sql).toBe('WHERE user_id = ? AND fun_stars IS ? AND note IS NOT ? AND performance_stars IS NOT ?');
    expect(where.params).toEqual(['u', null, null, 3]);
  });

  it('names the allowed operators when an operator does not fit the field', () => {
    expect(problemsOf(() => buildWhere('u', [{ field: 'note', operator: 'greater_than', value: 'a' }]))).toEqual([
      'filters[0]: Operator "greater_than" does not work for note. Allowed for note: equals, not_equals, contains.',
    ]);
    expect(problemsOf(() => buildWhere('u', [{ field: 'date', operator: 'contains', value: '12' }]))).toEqual([
      'filters[0]: Operator "contains" does not work for date. Allowed for date: equals, not_equals, less_than, less_or_equal, greater_than, greater_or_equal.',
    ]);
  });

  it('checks each value against the type of its field and reports every bad filter', () => {
    const problems = problemsOf(() =>
      buildWhere('u', [
        { field: 'date', operator: 'equals', value: '2026-02-30' },
        { field: 'start_time', operator: 'greater_than', value: 18 },
        { field: 'duration_minutes', operator: 'equals', value: '45' },
        { field: 'fun_stars', operator: 'equals', value: 6 },
        { field: 'date', operator: 'equals', value: null },
        { field: 'note', operator: 'contains', value: null },
      ]),
    );
    expect(problems).toHaveLength(6);
    expect(problems[0]).toMatch(/^filters\[0\]: date needs a calendar date .* got "2026-02-30"/);
    expect(problems[1]).toMatch(/^filters\[1\]: start_time needs a time of day .* got 18/);
    expect(problems[2]).toMatch(/^filters\[2\]: duration_minutes needs a whole number of minutes; got "45"/);
    expect(problems[3]).toMatch(/^filters\[3\]: fun_stars needs a whole number from 0 to 5/);
    expect(problems[4]).toMatch(/^filters\[4\]: Every session has a date, so null does not work here/);
    expect(problems[5]).toMatch(/^filters\[5\]: null only works with equals .* not with contains/);
  });

  it('rejects field names outside the allow-list', () => {
    const filter = { field: 'user_id', operator: 'equals', value: 'bob@example.com' } as unknown as Filter;
    expect(problemsOf(() => buildWhere('u', [filter]))[0]).toMatch(/^filters\[0\]: Unknown field "user_id"/);
  });
});

describe('buildFindQueries', () => {
  it('sorts by date and start time, pages with bound LIMIT and OFFSET, and counts all matches', () => {
    const { page, count } = buildFindQueries('u', {
      filters: [{ field: 'fun_stars', operator: 'greater_or_equal', value: 4 }],
      sort_by: 'start',
      sort_direction: 'descending',
      limit: 20,
      offset: 40,
    });
    expect(page.sql).toBe(
      'SELECT id, date, start_time, duration_minutes, performance_stars, fun_stars, note FROM practice_sessions ' +
        'WHERE user_id = ? AND fun_stars >= ? ORDER BY date DESC, start_time DESC LIMIT ? OFFSET ?',
    );
    expect(page.params).toEqual(['u', 4, 20, 40]);
    expect(count).toEqual({
      sql: 'SELECT count(*) AS total FROM practice_sessions WHERE user_id = ? AND fun_stars >= ?',
      params: ['u', 4],
    });
  });

  it('puts sessions without a rating last and breaks ties by start', () => {
    const { page } = buildFindQueries('u', {
      filters: [],
      sort_by: 'performance_stars',
      sort_direction: 'ascending',
      limit: 5,
      offset: 0,
    });
    expect(page.sql).toContain('ORDER BY performance_stars ASC NULLS LAST, date DESC, start_time DESC');
  });
});

describe('buildSummaryQuery', () => {
  it('without group_by returns one row of overall metrics', () => {
    const query = buildSummaryQuery('u', { filters: [], group_by: [] });
    expect(query.sql).toBe(
      'SELECT count(*) AS session_count, coalesce(sum(duration_minutes), 0) AS total_minutes, ' +
        'round(avg(duration_minutes), 1) AS average_minutes, round(avg(performance_stars), 1) AS average_performance_stars, ' +
        'round(avg(fun_stars), 1) AS average_fun_stars, count(*) OVER () AS total_groups ' +
        'FROM practice_sessions WHERE user_id = ? LIMIT ?',
    );
    expect(query.params).toEqual(['u', 100]);
  });

  it('groups and sorts by the group fields in the given order, without duplicates', () => {
    const query = buildSummaryQuery('u', {
      filters: [{ field: 'date', operator: 'greater_or_equal', value: '2026-01-01' }],
      group_by: ['year', 'month', 'fun_stars', 'month'],
    });
    expect(query.sql).toMatch(
      /^SELECT CAST\(substr\(date, 1, 4\) AS INTEGER\) AS year, substr\(date, 1, 7\) AS month, fun_stars AS fun_stars, count/,
    );
    expect(query.sql).toMatch(
      /WHERE user_id = \? AND date >= \? GROUP BY year, month, fun_stars ORDER BY year NULLS LAST, month NULLS LAST, fun_stars NULLS LAST LIMIT \?$/,
    );
    expect(query.params).toEqual(['u', '2026-01-01', 100]);
  });

  it('sorts weekdays from Monday, not alphabetically', () => {
    const query = buildSummaryQuery('u', { filters: [], group_by: ['weekday'] });
    expect(query.sql).toMatch(/GROUP BY weekday ORDER BY min\(strftime\('%u', date\)\) NULLS LAST LIMIT \?$/);
  });
});
