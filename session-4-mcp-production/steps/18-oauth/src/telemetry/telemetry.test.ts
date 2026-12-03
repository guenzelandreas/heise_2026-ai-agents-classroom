import type { ServerContext } from '@modelcontextprotocol/server';
import { SpanKind, SpanStatusCode } from '@opentelemetry/api';
import { InMemorySpanExporter, NodeTracerProvider, SimpleSpanProcessor } from '@opentelemetry/sdk-trace-node';
import { beforeEach, describe, expect, it } from 'vitest';
import { openDatabase } from '../practice/database.ts';
import { withToolSpan } from './tool-span.ts';
import { traceDb } from './trace-db.ts';

// Instead of src/telemetry/sdk.ts: spans stay in memory, nothing is exported.
const exporter = new InMemorySpanExporter();
new NodeTracerProvider({ spanProcessors: [new SimpleSpanProcessor(exporter)] }).register();
beforeEach(() => exporter.reset());

const TRACE_ID = '4bf92f3577b34da6a3ce929d0e0e4736';
const CALLER_SPAN_ID = '00f067aa0ba902b7';

function context(meta?: Record<string, string>): ServerContext {
  return { mcpReq: { id: 7, method: 'tools/call', _meta: meta } } as ServerContext;
}

describe('withToolSpan', () => {
  it("joins the caller's trace from params._meta and marks a tool error as error", async () => {
    const meta = { traceparent: `00-${TRACE_ID}-${CALLER_SPAN_ID}-01` };
    const text = 'Nothing was saved. Fix these operations ...\n- operations[0] (add): ...';
    await withToolSpan('change_practice_sessions', context(meta), () => ({
      isError: true,
      content: [{ type: 'text', text }],
    }));

    const [span] = exporter.getFinishedSpans();
    expect(span?.name).toBe('tools/call change_practice_sessions');
    expect(span?.kind).toBe(SpanKind.SERVER);
    expect(span?.spanContext().traceId).toBe(TRACE_ID);
    expect(span?.parentSpanContext?.spanId).toBe(CALLER_SPAN_ID);
    expect(span?.attributes).toMatchObject({ 'mcp.method.name': 'tools/call', 'error.type': 'tool_error' });
    expect(span?.status).toEqual({ code: SpanStatusCode.ERROR, message: text });
  });

  it('starts a new trace without trace context', async () => {
    await withToolSpan('find_practice_sessions', context(), () => ({ content: [] }));

    const [span] = exporter.getFinishedSpans();
    expect(span?.parentSpanContext).toBeUndefined();
    expect(span?.status.code).toBe(SpanStatusCode.UNSET);
  });
});

describe('traceDb', () => {
  it('records each statement inside its transaction, without parameter values, and marks a rollback', () => {
    const db = traceDb(openDatabase(':memory:'));
    expect(() =>
      db.transaction(() => {
        db.all('SELECT id FROM practice_sessions WHERE user_id = ?', ['secret@example.com']);
        throw new Error('roll back');
      }),
    ).toThrow('roll back');
    db.close();

    const [select, transaction] = exporter.getFinishedSpans();
    expect(select?.name).toBe('SELECT practice_sessions');
    expect(select?.kind).toBe(SpanKind.CLIENT);
    expect(select?.attributes).toEqual({
      'db.system.name': 'sqlite',
      'db.operation.name': 'SELECT',
      'db.collection.name': 'practice_sessions',
      'db.query.summary': 'SELECT practice_sessions',
      'db.query.text': 'SELECT id FROM practice_sessions WHERE user_id = ?',
      'db.response.returned_rows': 0,
    });
    expect(select?.parentSpanContext?.spanId).toBe(transaction?.spanContext().spanId);
    expect(transaction?.status).toEqual({ code: SpanStatusCode.ERROR, message: 'roll back' });
  });
});
