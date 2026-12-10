import { serve } from '@hono/node-server';
import { Mastra } from '@mastra/core/mastra';
import { type HonoBindings, type HonoVariables, MastraServer } from '@mastra/hono';
import { InMemoryTaskStore } from '@mastra/server/a2a/store';
import { createCelebrationAgent, createGiftAgent } from '@session-5/shared/agents';
import { model } from '@session-5/shared/model';
import { Hono } from 'hono';
import { logA2aTraffic } from './server-log.ts';

// The same two specialist agents as in step 20, now behind a network boundary.
// Every agent registered in Mastra gets, without any extra code:
//   agent card:  GET  /api/.well-known/<agentId>/agent-card.json
//   A2A:         POST /api/a2a/<agentId>   (JSON-RPC; A2A 0.3 by default, 1.0 with header `A2A-Version: 1.0`)
const mastra = new Mastra({
  agents: { giftAgent: createGiftAgent(model), celebrationAgent: createCelebrationAgent(model) },
  logger: false,
});

const port = 4121;
const app = new Hono<{ Bindings: HonoBindings; Variables: HonoVariables }>();

// Our own middleware runs before Mastra's routes and prints the A2A traffic.
app.use('/api/a2a/*', logA2aTraffic);
app.use('/api/.well-known/*', logA2aTraffic);

// Programmatic start: Mastra's Hono adapter registers all Mastra routes on our Hono app.
// No `mastra dev`, no build step. Without a task store, every A2A message fails
// (`Cannot read properties of undefined (reading 'loadWithVersion')`).
// In memory: tasks are gone after a restart.
const server = new MastraServer({ app, mastra, taskStore: new InMemoryTaskStore() });
await server.init();

serve({ fetch: app.fetch, port }, () => {
  console.log(`🦌 A2A server for the Gift Elf and the Party Reindeer on http://localhost:${port}`);
  console.log(`   📇 http://localhost:${port}/api/.well-known/giftAgent/agent-card.json`);
  console.log(`   📇 http://localhost:${port}/api/.well-known/celebrationAgent/agent-card.json`);
});
