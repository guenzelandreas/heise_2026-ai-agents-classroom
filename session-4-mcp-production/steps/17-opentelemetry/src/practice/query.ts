// Builds the SQL for finding and summarizing practice sessions. Values always become bound
// parameters; field, operator, sort, and group names only select SQL text from the maps below.
import type { SqlValue } from './database.ts';
import { isCalendarDate, isWallClockTime, MAX_STARS, ValidationError } from './session.ts';

export const FILTER_FIELDS = [
  'date',
  'start_time',
  'duration_minutes',
  'performance_stars',
  'fun_stars',
  'note',
] as const;
export type FilterField = (typeof FILTER_FIELDS)[number];

export const OPERATORS = [
  'equals',
  'not_equals',
  'less_than',
  'less_or_equal',
  'greater_than',
  'greater_or_equal',
  'contains',
] as const;
export type Operator = (typeof OPERATORS)[number];

export interface Filter {
  field: FilterField;
  operator: Operator;
  value: string | number | null;
}

const COMPARISONS: readonly Operator[] = [
  'equals',
  'not_equals',
  'less_than',
  'less_or_equal',
  'greater_than',
  'greater_or_equal',
];

export const ALLOWED_OPERATORS: Record<FilterField, readonly Operator[]> = {
  date: COMPARISONS,
  start_time: COMPARISONS,
  duration_minutes: COMPARISONS,
  performance_stars: COMPARISONS,
  fun_stars: COMPARISONS,
  note: ['equals', 'not_equals', 'contains'],
};

/** Fields that may be empty: `equals null` finds sessions without a value, `not_equals null` those with one. */
const NULLABLE_FIELDS: readonly FilterField[] = ['performance_stars', 'fun_stars', 'note'];

// IS and IS NOT also compare with NULL, and a session without a value counts as "not equal" to any value.
const SQL_OPERATORS: Record<Operator, string> = {
  equals: 'IS',
  not_equals: 'IS NOT',
  less_than: '<',
  less_or_equal: '<=',
  greater_than: '>',
  greater_or_equal: '>=',
  contains: '',
};

export const SORT_FIELDS = ['start', 'duration_minutes', 'performance_stars', 'fun_stars'] as const;
export type SortField = (typeof SORT_FIELDS)[number];

export const SORT_DIRECTIONS = ['ascending', 'descending'] as const;
export type SortDirection = (typeof SORT_DIRECTIONS)[number];

export const GROUP_FIELDS = [
  'year',
  'month',
  'day',
  'weekday',
  'hour_of_day',
  'performance_stars',
  'fun_stars',
] as const;
export type GroupField = (typeof GROUP_FIELDS)[number];

export const WEEKDAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'] as const;
export type Weekday = (typeof WEEKDAYS)[number];

// strftime('%u') is the ISO weekday: 1 = Monday, 7 = Sunday.
const WEEKDAY_NAME = `CASE strftime('%u', date) ${WEEKDAYS.map((day, i) => `WHEN '${i + 1}' THEN '${day}'`).join(' ')} END`;

/** SQL for the value of each group field, and for its sort order where that differs from the value. */
const GROUP_EXPRESSIONS: Record<GroupField, { value: string; sort?: string }> = {
  year: { value: 'CAST(substr(date, 1, 4) AS INTEGER)' },
  month: { value: 'substr(date, 1, 7)' },
  day: { value: 'date' },
  weekday: { value: WEEKDAY_NAME, sort: "min(strftime('%u', date))" },
  hour_of_day: { value: 'CAST(substr(start_time, 1, 2) AS INTEGER)' },
  performance_stars: { value: 'performance_stars' },
  fun_stars: { value: 'fun_stars' },
};

export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 100;
export const MAX_SUMMARY_ROWS = 100;
export const MAX_FILTERS = 20;

export interface SqlQuery {
  sql: string;
  params: SqlValue[];
}

const COLUMNS = 'id, date, start_time, duration_minutes, performance_stars, fun_stars, note';

/** WHERE clause for one user and all filters (combined with AND). Throws a ValidationError listing every bad filter. */
export function buildWhere(userId: string, filters: readonly Filter[]): SqlQuery {
  const conditions = ['user_id = ?'];
  const params: SqlValue[] = [userId];
  const problems: string[] = [];
  if (filters.length > MAX_FILTERS) {
    problems.push(`Too many filters (${filters.length}). Use at most ${MAX_FILTERS}.`);
  }

  filters.forEach((filter, index) => {
    const problem = checkFilter(filter);
    if (problem) {
      problems.push(`filters[${index}]: ${problem}`);
    } else if (filter.operator === 'contains') {
      // unicode_lower is registered in openDatabase.
      conditions.push(`instr(unicode_lower(${filter.field}), unicode_lower(?)) > 0`);
      params.push(filter.value);
    } else {
      conditions.push(`${filter.field} ${SQL_OPERATORS[filter.operator]} ?`);
      params.push(filter.value);
    }
  });

  if (problems.length > 0) throw new ValidationError(problems);
  return { sql: `WHERE ${conditions.join(' AND ')}`, params };
}

/** What is wrong with a filter, or null if it is fine. */
export function checkFilter({ field, operator, value }: Filter): string | null {
  if (!FILTER_FIELDS.includes(field)) {
    return `Unknown field "${field}". Use one of: ${FILTER_FIELDS.join(', ')}.`;
  }
  const allowed = ALLOWED_OPERATORS[field];
  if (!allowed.includes(operator)) {
    return `Operator "${operator}" does not work for ${field}. Allowed for ${field}: ${allowed.join(', ')}.`;
  }
  if (value === null) {
    if (!NULLABLE_FIELDS.includes(field)) {
      return `Every session has a ${field}, so null does not work here. Only ${NULLABLE_FIELDS.join(', ')} can be empty.`;
    }
    if (operator !== 'equals' && operator !== 'not_equals') {
      return `null only works with equals (no value) or not_equals (has a value), not with ${operator}.`;
    }
    return null;
  }

  switch (field) {
    case 'date':
      return typeof value === 'string' && isCalendarDate(value)
        ? null
        : `date needs a calendar date as a string in the format YYYY-MM-DD, for example "2026-12-03"; got ${JSON.stringify(value)}.`;
    case 'start_time':
      return typeof value === 'string' && isWallClockTime(value)
        ? null
        : `start_time needs a time of day as a string in the format HH:MM (24-hour clock), for example "18:30"; got ${JSON.stringify(value)}.`;
    case 'duration_minutes':
      return Number.isInteger(value)
        ? null
        : `duration_minutes needs a whole number of minutes; got ${JSON.stringify(value)}.`;
    case 'performance_stars':
    case 'fun_stars':
      return Number.isInteger(value) && (value as number) >= 0 && (value as number) <= MAX_STARS
        ? null
        : `${field} needs a whole number from 0 to ${MAX_STARS} (or null for "no rating"); got ${JSON.stringify(value)}.`;
    case 'note':
      return typeof value === 'string' && value.length > 0
        ? null
        : `note needs a non-empty string (or null for "no note"); got ${JSON.stringify(value)}.`;
  }
}

export interface FindOptions {
  filters: readonly Filter[];
  sort_by: SortField;
  sort_direction: SortDirection;
  limit: number;
  offset: number;
}

/** One page of sessions and the query for the total number of matches. */
export function buildFindQueries(userId: string, options: FindOptions): { page: SqlQuery; count: SqlQuery } {
  if (!SORT_FIELDS.includes(options.sort_by)) {
    throw new ValidationError([`Unknown sort_by "${options.sort_by}". Use one of: ${SORT_FIELDS.join(', ')}.`]);
  }
  const where = buildWhere(userId, options.filters);
  const direction = options.sort_direction === 'ascending' ? 'ASC' : 'DESC';
  // Sessions without a rating come last in both directions. Date and start time are unique per
  // user, so they make the order total, which offset paging needs.
  const orderBy =
    options.sort_by === 'start'
      ? `date ${direction}, start_time ${direction}`
      : `${options.sort_by} ${direction} NULLS LAST, date DESC, start_time DESC`;
  return {
    page: {
      sql: `SELECT ${COLUMNS} FROM practice_sessions ${where.sql} ORDER BY ${orderBy} LIMIT ? OFFSET ?`,
      params: [...where.params, options.limit, options.offset],
    },
    count: { sql: `SELECT count(*) AS total FROM practice_sessions ${where.sql}`, params: where.params },
  };
}

export interface SummaryOptions {
  filters: readonly Filter[];
  group_by: readonly GroupField[];
}

/**
 * One row per group with fixed metrics, sorted by the group fields in the given order.
 * Fetches at most MAX_SUMMARY_ROWS rows; `total_groups` in each row tells how many there are.
 */
export function buildSummaryQuery(userId: string, options: SummaryOptions): SqlQuery {
  const unknown = options.group_by.filter((group) => !GROUP_FIELDS.includes(group));
  if (unknown.length > 0) {
    throw new ValidationError([`Unknown group_by ${unknown.join(', ')}. Use any of: ${GROUP_FIELDS.join(', ')}.`]);
  }
  const where = buildWhere(userId, options.filters);
  const groups = [...new Set(options.group_by)];
  const groupColumns = groups.map((group) => `${GROUP_EXPRESSIONS[group].value} AS ${group}`);
  const sortColumns = groups.map((group) => `${GROUP_EXPRESSIONS[group].sort ?? group} NULLS LAST`);
  const metrics = [
    'count(*) AS session_count',
    'coalesce(sum(duration_minutes), 0) AS total_minutes',
    'round(avg(duration_minutes), 1) AS average_minutes',
    'round(avg(performance_stars), 1) AS average_performance_stars',
    'round(avg(fun_stars), 1) AS average_fun_stars',
    'count(*) OVER () AS total_groups',
  ];
  const grouping = groups.length > 0 ? ` GROUP BY ${groups.join(', ')} ORDER BY ${sortColumns.join(', ')}` : '';
  return {
    sql: `SELECT ${[...groupColumns, ...metrics].join(', ')} FROM practice_sessions ${where.sql}${grouping} LIMIT ?`,
    params: [...where.params, MAX_SUMMARY_ROWS],
  };
}
