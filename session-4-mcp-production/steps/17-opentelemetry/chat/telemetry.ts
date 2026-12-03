import { setTimeout as delay } from 'node:timers/promises';
import { SpanType } from '@mastra/core/observability';
import { Observability } from '@mastra/observability';
import { OtelBridge } from '@mastra/otel-bridge';
import { NodeSDK } from '@opentelemetry/sdk-node';

// The same OpenTelemetry SDK as in the server, started on import, with its own service name: the
// chat reads the project's .env too, whose OTEL_SERVICE_NAME is meant for the server.
const sdk = new NodeSDK({ serviceName: 'practice-chat', metricReaders: [], logRecordProcessors: [] });
sdk.start();

/**
 * Mastra's tracing for `new Mastra({ observability })`. The bridge turns Mastra's spans (agent run,
 * model call, tool call) into OpenTelemetry spans. MCPClient sends the tool call span's traceparent
 * in params._meta of tools/call, so the server's spans join the same trace.
 */
export const observability = new Observability({
  configs: {
    default: {
      serviceName: 'practice-chat',
      bridge: new OtelBridge(),
      // Leaves out Mastra's bookkeeping spans, so the trace shows the agent, model calls, and tool calls.
      excludeSpanTypes: [SpanType.GENERIC, SpanType.MODEL_CHUNK, SpanType.PROCESSOR_RUN, SpanType.MAPPING],
    },
  },
});

// Spans leave in batches: when the chat is done, export the rest. Without a reachable collector, the
// exporter would retry for about 8 seconds and then fail, so stop waiting after 2 seconds.
process.once('beforeExit', async () => {
  await Promise.race([sdk.shutdown().catch(() => {}), delay(2000)]);
  process.exit();
});
