import { randomUUID } from 'node:crypto';
import { decodeCursor, encodeCursor, queryFingerprint } from './cursor.ts';
import type { Database } from './database.ts';
import {
  buildFindQueries,
  buildSummaryQuery,
  type Filter,
  type GroupField,
  MAX_SUMMARY_ROWS,
  type SortDirection,
  type SortField,
  type Weekday,
} from './query.ts';
import { checkFields, type PracticeSession, type SessionFields, ValidationError } from './session.ts';

// ---------------------------------------------------------------------------------------------
// Change

type Optional<T, K extends keyof T> = Omit<T, K> & Partial<Pick<T, K>>;

export type AddOperation = { action: 'add' } & Optional<SessionFields, 'performance_stars' | 'fun_stars' | 'note'>;
/** Only the fields to change; null clears performance_stars, fun_stars, or note. */
export type UpdateOperation = { action: 'update'; id: string } & Partial<SessionFields>;
export type DeleteOperation = { action: 'delete'; id: string };
export type ChangeOperation = AddOperation | UpdateOperation | DeleteOperation;

export interface ChangeResult {
  action: ChangeOperation['action'];
  status: 'added' | 'updated' | 'deleted' | 'unchanged';
  /** The session after the operation; for a deletion, the session that was deleted. */
  session: PracticeSession;
}

/**
 * Applies all operations in the given order, in one transaction. If any operation fails, nothing
 * is saved and a ValidationError lists every failing operation with its index.
 */
export function changeSessions(db: Database, userId: string, operations: readonly ChangeOperation[]): ChangeResult[] {
  return db.transaction(() => {
    const batch: Batch = { db, userId, addedBy: new Map(), usedBy: new Map() };
    const results: ChangeResult[] = [];
    const problems: string[] = [];
    for (const [index, operation] of operations.entries()) {
      const outcome =
        operation.action === 'add'
          ? addSession(batch, operation, index)
          : operation.action === 'update'
            ? updateSession(batch, operation, index)
            : deleteSession(batch, operation, index);
      if (Array.isArray(outcome)) {
        problems.push(...outcome.map((problem) => `operations[${index}] (${operation.action}): ${problem}`));
      } else {
        results.push(outcome);
      }
    }
    // Throwing rolls the transaction back, so a failed call saves nothing.
    if (problems.length > 0) {
      throw new ValidationError(problems, 'Nothing was saved. Fix these operations and send all operations again:');
    }
    return results;
  });
}

/** State of one call to changeSessions. Each operation returns its result or its problems. */
interface Batch {
  db: Database;
  userId: string;
  /** Session id -> index of the operation in this call that added it. */
  addedBy: Map<string, number>;
  /** Session id -> index of the update or delete operation in this call that used it. */
  usedBy: Map<string, number>;
}

function addSession({ db, userId, addedBy }: Batch, operation: AddOperation, index: number): ChangeResult | string[] {
  const fields: SessionFields = {
    date: operation.date,
    start_time: operation.start_time,
    duration_minutes: operation.duration_minutes,
    performance_stars: operation.performance_stars ?? null,
    fun_stars: operation.fun_stars ?? null,
    note: operation.note ?? null,
  };
  const invalid = checkFields(fields);
  if (invalid.length > 0) return invalid;

  const existing = findAt(db, userId, fields.date, fields.start_time);
  if (existing && addedBy.has(existing.id)) {
    return [
      `operations[${addedBy.get(existing.id)}] already adds a session on ${fields.date} at ${fields.start_time}. ` +
        'Remove one of the two operations or change its start_time.',
    ];
  }
  if (existing && sameFields(existing, fields)) {
    // A repeated add (for example a retry after a timeout) changes nothing.
    return { action: 'add', status: 'unchanged', session: existing };
  }
  if (existing) {
    return [
      `A session on ${fields.date} at ${fields.start_time} already exists (id ${existing.id}). ` +
        'To change it, use action "update" with this id; for another session that day, use another start_time.',
    ];
  }

  const session: PracticeSession = { id: randomUUID(), ...fields };
  db.run(
    'INSERT INTO practice_sessions (id, user_id, date, start_time, duration_minutes, performance_stars, fun_stars, note) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    [
      session.id,
      userId,
      session.date,
      session.start_time,
      session.duration_minutes,
      session.performance_stars,
      session.fun_stars,
      session.note,
    ],
  );
  addedBy.set(session.id, index);
  return { action: 'add', status: 'added', session };
}

function updateSession(batch: Batch, operation: UpdateOperation, index: number): ChangeResult | string[] {
  const { action: _, id, ...changes } = operation;
  const existing = useSession(batch, id, index);
  if (Array.isArray(existing)) return existing;
  if (Object.keys(changes).length === 0) {
    return ['Nothing to change. Add at least one field besides id, or remove the operation.'];
  }
  const invalid = checkFields(changes);
  if (invalid.length > 0) return invalid;

  const session: PracticeSession = { ...existing, ...changes };
  if (sameFields(existing, session)) {
    return { action: 'update', status: 'unchanged', session: existing };
  }
  const other = findAt(batch.db, batch.userId, session.date, session.start_time);
  if (other && other.id !== id) {
    return [
      `Another session already exists on ${session.date} at ${session.start_time} (id ${other.id}). ` +
        'Choose another date or start_time, or delete or move that session in an earlier operation.',
    ];
  }
  batch.db.run(
    'UPDATE practice_sessions SET date = ?, start_time = ?, duration_minutes = ?, performance_stars = ?, fun_stars = ?, note = ? WHERE user_id = ? AND id = ?',
    [
      session.date,
      session.start_time,
      session.duration_minutes,
      session.performance_stars,
      session.fun_stars,
      session.note,
      batch.userId,
      id,
    ],
  );
  return { action: 'update', status: 'updated', session };
}

function deleteSession(batch: Batch, operation: DeleteOperation, index: number): ChangeResult | string[] {
  const existing = useSession(batch, operation.id, index);
  if (Array.isArray(existing)) return existing;
  batch.db.run('DELETE FROM practice_sessions WHERE user_id = ? AND id = ?', [batch.userId, operation.id]);
  return { action: 'delete', status: 'deleted', session: existing };
}

/** The user's session with this id, if no earlier operation of this call used it. */
function useSession({ db, userId, usedBy }: Batch, id: string, index: number): PracticeSession | string[] {
  const earlier = usedBy.get(id);
  if (earlier !== undefined) {
    return [
      `id ${id} already appears in operations[${earlier}]. Each session may appear in only one update or delete per call; ` +
        'merge the changes into one operation.',
    ];
  }
  usedBy.set(id, index);
  const session = db.get<PracticeSession>(`${SELECT_SESSION} WHERE user_id = ? AND id = ?`, [userId, id]);
  return session ?? [`No practice session with id "${id}". Call find_practice_sessions to get valid ids.`];
}

const SELECT_SESSION =
  'SELECT id, date, start_time, duration_minutes, performance_stars, fun_stars, note FROM practice_sessions';

function findAt(db: Database, userId: string, date: string, startTime: string): PracticeSession | undefined {
  return db.get<PracticeSession>(`${SELECT_SESSION} WHERE user_id = ? AND date = ? AND start_time = ?`, [
    userId,
    date,
    startTime,
  ]);
}

function sameFields(a: SessionFields, b: SessionFields): boolean {
  return (
    a.date === b.date &&
    a.start_time === b.start_time &&
    a.duration_minutes === b.duration_minutes &&
    a.performance_stars === b.performance_stars &&
    a.fun_stars === b.fun_stars &&
    a.note === b.note
  );
}

// ---------------------------------------------------------------------------------------------
// Find

export interface FindRequest {
  filters: readonly Filter[];
  sort_by: SortField;
  sort_direction: SortDirection;
  limit: number;
  cursor?: string | undefined;
}

export interface FindResult {
  sessions: PracticeSession[];
  /** Number of sessions that match the filters, on all pages. */
  total: number;
  /** Pass it as `cursor` to get the next page; null on the last page. */
  next_cursor: string | null;
}

export function findSessions(db: Database, userId: string, request: FindRequest): FindResult {
  const fingerprint = queryFingerprint([request.filters, request.sort_by, request.sort_direction]);
  const offset = request.cursor ? decodeCursor(request.cursor, fingerprint) : 0;
  const { page, count } = buildFindQueries(userId, { ...request, offset });

  const sessions = db.all<PracticeSession>(page.sql, page.params);
  const total = db.get<{ total: number }>(count.sql, count.params)?.total ?? 0;
  const nextOffset = offset + sessions.length;
  return {
    sessions,
    total,
    next_cursor: sessions.length > 0 && nextOffset < total ? encodeCursor(nextOffset, fingerprint) : null,
  };
}

// ---------------------------------------------------------------------------------------------
// Summarize

export interface SummaryRequest {
  filters: readonly Filter[];
  group_by: readonly GroupField[];
}

/** The values of the group fields (only those grouped by). */
export interface GroupValues {
  /** For example 2026. */
  year?: number;
  /** YYYY-MM */
  month?: string;
  /** YYYY-MM-DD */
  day?: string;
  weekday?: Weekday;
  /** 0-23, from start_time. */
  hour_of_day?: number;
  /** null = not rated. */
  performance_stars?: number | null;
  fun_stars?: number | null;
}

/** The group fields (only those grouped by) and the metrics of one group. */
export type SummaryRow = GroupValues & {
  session_count: number;
  total_minutes: number;
  average_minutes: number | null;
  average_performance_stars: number | null;
  average_fun_stars: number | null;
};

export interface SummaryResult {
  rows: SummaryRow[];
  /** Number of groups; more than rows.length if the result was cut at MAX_SUMMARY_ROWS. */
  total_groups: number;
  truncated: boolean;
}

export function summarizeSessions(db: Database, userId: string, request: SummaryRequest): SummaryResult {
  const query = buildSummaryQuery(userId, request);
  const rows = db.all<SummaryRow & { total_groups: number }>(query.sql, query.params);
  const total_groups = rows[0]?.total_groups ?? 0;
  return {
    rows: rows.map(({ total_groups: _, ...row }) => row),
    total_groups,
    truncated: total_groups > MAX_SUMMARY_ROWS,
  };
}
