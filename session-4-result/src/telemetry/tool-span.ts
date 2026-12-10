import type { CallToolResult, ServerContext } from '@modelcontextprotocol/server';
import { propagation, ROOT_CONTEXT, SpanKind, SpanStatusCode, trace } from '@opentelemetry/api';

// Without a started SDK (src/telemetry/sdk.ts), as in the tests, this tracer records nothing.
const tracer = trace.getTracer('practice-journal');

/**
 * Runs a tool call in a span that follows the OpenTelemetry semantic conventions for MCP:
 * `tools/call <tool>`, kind SERVER. The MCP SDK has no tracing of its own.
 */
export function withToolSpan(
  tool: string,
  ctx: ServerContext,
  run: () => CallToolResult | Promise<CallToolResult>,
): Promise<CallToolResult> {
  // MCP carries W3C Trace Context in the request's params._meta (traceparent, tracestate), not in
  // HTTP headers. If the client sent one, this span joins the client's trace; otherwise it is a root span.
  const parent = propagation.extract(ROOT_CONTEXT, ctx.mcpReq._meta ?? {});
  const attributes = {
    'mcp.method.name': ctx.mcpReq.method,
    'gen_ai.operation.name': 'execute_tool',
    'gen_ai.tool.name': tool,
    'jsonrpc.request.id': String(ctx.mcpReq.id),
    'network.protocol.name': 'http',
    'network.transport': 'tcp',
  };
  return tracer.startActiveSpan(`tools/call ${tool}`, { kind: SpanKind.SERVER, attributes }, parent, async (span) => {
    try {
      const result = await run();
      // A tool error is a normal result with isError: true, not a JSON-RPC error. Its text says why.
      if (result.isError) {
        const text = result.content.find((part) => part.type === 'text')?.text;
        span.setAttribute('error.type', 'tool_error');
        span.setStatus({ code: SpanStatusCode.ERROR, message: text });
      }
      return result;
    } catch (error) {
      span.setAttribute('error.type', error instanceof Error ? error.name : 'unknown');
      span.setStatus({ code: SpanStatusCode.ERROR, message: String(error) });
      throw error;
    } finally {
      span.end();
    }
  });
}
