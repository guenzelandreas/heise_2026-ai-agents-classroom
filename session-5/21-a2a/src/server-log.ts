import type { MiddlewareHandler } from 'hono';
import { printA2aRequest, printA2aResponse } from './a2a-log.ts';

// Hono middleware in front of Mastra's A2A routes: prints what arrives and what goes back.
export const logA2aTraffic: MiddlewareHandler = async (c, next) => {
  const agentId = c.req.path.replace('/agent-card.json', '').split('/').at(-1);
  const who = `🦌 ${agentId}`;
  const version = c.req.header('A2A-Version') ?? '0.3 (no A2A-Version header)';

  if (c.req.method === 'GET') {
    console.log(`\n${who} 📇 agent card requested, A2A ${version}`);
    return next();
  }

  const body = await c.req.raw.clone().text();
  // Breakpoint 21.3: an A2A request arrives at the server. Inspect `JSON.parse(body)`.
  printA2aRequest(who, 'cyan', c.req.path, version, body);
  await next();
  if (c.res.headers.get('Content-Type')?.includes('application/json')) {
    printA2aResponse(who, 'cyan', await c.res.clone().text());
  }
};
