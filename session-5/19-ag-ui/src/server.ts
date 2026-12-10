import { createServer } from 'node:http';
import { styleText } from 'node:util';
import type { RunAgentInput } from '@ag-ui/core';
import { EventEncoder } from '@ag-ui/encoder';
import { MastraAgent } from '@ag-ui/mastra';
import { Agent } from '@mastra/core/agent';
import { noServerState } from '@session-5/shared/agents';
import { model } from '@session-5/shared/model';
import { celebrationTools, giftTools } from '@session-5/shared/tools';

// One agent with ALL tools of both domains. No subagents, no network between agents.
// For a handful of tools, this is often all you need.
const christmasHelper = new Agent({
  id: 'christmasHelper',
  name: 'Christmas Helper',
  instructions: `You are Santa's little helper 🎅 and organize my Christmas.
You manage my presents 🎁 and my family celebrations 🎄 with your tools.
Never invent people, presents, or celebrations: read them with your tools.
If a request fits several celebrations or people, ask me which one I mean.
Answer short and cheerful, in plain text without Markdown, with a few Christmas emojis.`,
  model,
  tools: { ...giftTools, ...celebrationTools },
  defaultOptions: noServerState,
});

const port = 4119;

// One line per event; the many small text chunks are printed as running text.
let inText = false;
function logEvent(event: { type: string; delta?: string; toolCallName?: string }): void {
  if (event.type === 'TEXT_MESSAGE_CHUNK' || event.type === 'TEXT_MESSAGE_CONTENT') {
    if (!inText) process.stdout.write(styleText('dim', `   → ${event.type} × n: `));
    inText = true;
    process.stdout.write(event.delta ?? '');
    return;
  }
  if (inText) process.stdout.write('\n');
  inText = false;
  console.log(styleText('dim', `   → ${event.type}`), event.toolCallName ?? '');
}

// AG-UI over HTTP: the client POSTs a RunAgentInput (threadId, runId, the whole message
// history, state, client tools) and gets one run back as a stream of events (SSE).
// The server keeps no conversation: the client sends the history with every run.
createServer(async (req, res) => {
  if (req.method !== 'POST' || req.url !== '/agent') {
    res.writeHead(404).end('🎄 Nothing here. POST /agent is where the elves work.');
    return;
  }

  let body = '';
  for await (const chunk of req) body += chunk;
  const input = JSON.parse(body) as RunAgentInput;
  // Breakpoint 19.1: `input.messages` is the whole conversation, sent by the client.
  console.log(
    styleText(['bold', 'green'], `\n🎁 POST /agent`),
    `thread ${input.threadId}, run ${input.runId}, ${input.messages.length} message(s) from the client`,
  );

  // `@ag-ui/mastra` translates between AG-UI and Mastra: AG-UI messages in,
  // Mastra's stream chunks out as AG-UI events.
  const agent = new MastraAgent({ agent: christmasHelper, resourceId: 'me' });
  const encoder = new EventEncoder({ accept: req.headers.accept });
  res.writeHead(200, { 'Content-Type': encoder.getContentType(), 'Cache-Control': 'no-cache' });

  agent.run(input).subscribe({
    next: (event) => {
      // Breakpoint 19.2: one AG-UI event on its way to the client. Inspect `event.type`.
      logEvent(event);
      res.write(encoder.encode(event));
    },
    error: (error: unknown) => {
      console.error('💥 Run failed:', error);
      res.end();
    },
    complete: () => {
      console.log(inText ? '\n' : '');
      inText = false;
      res.end();
    },
  });
}).listen(port, () => {
  console.log(`🎅 AG-UI server ready: POST http://localhost:${port}/agent`);
});
