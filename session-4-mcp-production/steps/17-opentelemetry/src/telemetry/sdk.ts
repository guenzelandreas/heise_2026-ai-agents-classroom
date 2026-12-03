import { setTimeout as delay } from 'node:timers/promises';
import { NodeSDK } from '@opentelemetry/sdk-node';

// Starts OpenTelemetry as soon as it is imported. Only src/main.ts imports this module, so tests
// record no spans and contact no collector.
//
// The SDK reads the standard OTEL_* variables: OTEL_EXPORTER_OTLP_ENDPOINT (default
// http://localhost:4318, OTLP over HTTP) and OTEL_TRACES_EXPORTER (default otlp; console prints
// every span to the terminal instead). Export errors are dropped silently unless OTEL_LOG_LEVEL
// is set, so the server runs the same without a collector.
const sdk = new NodeSDK({
  serviceName: process.env.OTEL_SERVICE_NAME ?? 'practice-journal',
  // This step only looks at traces: no metrics and no log records.
  metricReaders: [],
  logRecordProcessors: [],
});
sdk.start();

/**
 * Exports the spans still waiting in the current batch. Without a reachable collector, the exporter
 * would retry for about 8 seconds and then fail, so stop waiting after 2 seconds.
 */
export async function shutdownTelemetry(): Promise<void> {
  await Promise.race([sdk.shutdown().catch(() => {}), delay(2000)]);
}
