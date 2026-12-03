import './telemetry/sdk.ts';
import { createApp } from './app.ts';
import { openDatabase } from './practice/database.ts';
import { shutdownTelemetry } from './telemetry/sdk.ts';
import { traceDb } from './telemetry/trace-db.ts';

const port = Number(process.env.PORT ?? 3000);
const host = process.env.HOST ?? '127.0.0.1';

const db = traceDb(openDatabase(process.env.DATABASE_PATH));
const app = createApp({ db });

const server = app.listen(port, host, (error) => {
  if (error) {
    console.error(`Cannot start the server: ${error.message}`);
    process.exit(1);
  }
  console.log(`Listening on http://${host}:${port}`);
});

function shutdown() {
  server.close(async () => {
    db.close();
    await shutdownTelemetry();
    process.exit(0);
  });
  server.closeAllConnections();
}
process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);
