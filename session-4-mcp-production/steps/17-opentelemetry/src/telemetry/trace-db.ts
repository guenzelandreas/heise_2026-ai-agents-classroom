import { type Attributes, type Span, SpanKind, SpanStatusCode, trace } from '@opentelemetry/api';
import type { Database, SqlValue } from '../practice/database.ts';

const tracer = trace.getTracer('practice-journal');

/**
 * Wraps the database so that every SQL statement becomes a span (OpenTelemetry semantic
 * conventions for databases), and a transaction becomes the parent of its statements.
 */
export function traceDb(db: Database): Database {
  return {
    all<T>(sql: string, params?: readonly SqlValue[]) {
      return statement(sql, (span) => {
        const rows = db.all<T>(sql, params);
        span.setAttribute('db.response.returned_rows', rows.length);
        return rows;
      });
    },
    get<T>(sql: string, params?: readonly SqlValue[]) {
      return statement(sql, () => db.get<T>(sql, params));
    },
    run(sql, params) {
      return statement(sql, () => db.run(sql, params));
    },
    transaction(work) {
      return inSpan('transaction', SpanKind.INTERNAL, { 'db.system.name': 'sqlite' }, () => db.transaction(work));
    },
    close() {
      db.close();
    },
  };
}

/**
 * One CLIENT span per statement. db.query.text is the SQL with its ? placeholders: the values are
 * bound separately, so no user data ends up in the trace.
 */
function statement<T>(sql: string, run: (span: Span) => T): T {
  const operation = sql.trimStart().split(/\s/, 1)[0]?.toUpperCase() ?? 'SQL';
  const table = /\b(?:FROM|INTO|UPDATE)\s+(\w+)/i.exec(sql)?.[1];
  const summary = table ? `${operation} ${table}` : operation;
  const attributes: Attributes = {
    'db.system.name': 'sqlite',
    'db.operation.name': operation,
    'db.collection.name': table,
    'db.query.summary': summary,
    'db.query.text': sql,
  };
  return inSpan(summary, SpanKind.CLIENT, attributes, run);
}

/** Runs synchronous work in an active span; a thrown error (e.g. a rollback) marks the span as failed. */
function inSpan<T>(name: string, kind: SpanKind, attributes: Attributes, run: (span: Span) => T): T {
  return tracer.startActiveSpan(name, { kind, attributes }, (span) => {
    try {
      return run(span);
    } catch (error) {
      span.setAttribute('error.type', error instanceof Error ? error.name : 'unknown');
      span.setStatus({ code: SpanStatusCode.ERROR, message: error instanceof Error ? error.message : String(error) });
      throw error;
    } finally {
      span.end();
    }
  });
}
